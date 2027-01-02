import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'

/* PACT101 — Demandes de ticket (portail) : prendre_en_charge lie un ticket
   SAV EXISTANT (le serveur n'en crée jamais un lui-même) ; le lien affiché
   vient de la réponse serveur, jamais un ticket fictif côté client. */

vi.mock('../../../api/portailApi', () => ({
  default: { admin: { aTraiter: { lire: vi.fn(() => new Promise(() => {})) }, comptes: { liste: vi.fn(() => Promise.resolve({ data: { count: 0, next: null, previous: null, results: [] } })) }, demandesTicket: { liste: vi.fn(), prendreEnCharge: vi.fn(), lierTicket: vi.fn() } } },
}))
vi.mock('../../../api/savApi', () => ({ default: { getTickets: vi.fn() } }))

import portailApi from '../../../api/portailApi'
import savApi from '../../../api/savApi'
import DemandesTicketPortailAdmin from './DemandesTicketPortailAdmin'
import PortailAdminPage from './PortailAdminPage'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { enveloppe, pagine } from './paginationTest'

import bureau from '../../../../../backend/django_core/apps/portail/contract_samples/bureau_demandes_ticket.json'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider>{ui}</ThemeProvider></MemoryRouter>)
}

// PT-36 — la ligne de la liste SAV, prise au contrat du ticket.
const TICKET = { ...exempleContrat('sav', 'ticket_detail'), date_creation: '2026-10-08T09:00:00Z', description: 'Onduleur arrêté' }

describe('DemandesTicketPortailAdmin — PACT101', () => {
  it('affiche la liste avec sujet et statut', async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({
      data: enveloppe([{
        id: 1, client_id: 5, chantier_id: null, sujet: 'Onduleur en panne',
        statut: 'soumise', ticket_id: null, date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    renderPage(<DemandesTicketPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Onduleur en panne').length).toBeGreaterThan(0))
    expect(screen.getAllByText('Soumise').length).toBeGreaterThan(0)
  })

  it('affiche un état vide quand aucune demande', async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({ data: enveloppe([]) })
    renderPage(<DemandesTicketPortailAdmin />)
    expect((await screen.findAllByText('Aucune demande')).length).toBeGreaterThan(0)
  })

  it("prend en charge une demande soumise en liant un ticket SAV existant", async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({
      data: enveloppe([{
        id: 3, client_id: 9, chantier_id: 21, sujet: 'Fuite au toit',
        statut: 'soumise', ticket_id: null, date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    portailApi.admin.demandesTicket.prendreEnCharge.mockResolvedValue({
      data: {
        id: 3, client_id: 9, chantier_id: 21, sujet: 'Fuite au toit',
        statut: 'prise_en_charge', ticket_id: 77, date_creation: '2026-08-01T08:00:00Z',
      },
    })
    savApi.getTickets.mockResolvedValue({ data: enveloppe([TICKET, { ...TICKET, id: 77, reference: 'SAV-77' }]) })
    renderPage(<DemandesTicketPortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('Fuite au toit').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: /Prendre en charge/ })[0])
    // DataTable rend simultanément table (desktop) et cartes (mobile) : l'état
    // `edit` étant partagé, les DEUX vues basculent en édition (même patron
    // que WarrantyClaimsPage.test.jsx) — on agit sur la première occurrence.
    const champ = (await screen.findAllByLabelText('Ticket SAV à lier — Fuite au toit'))[0]
    // PT-36 — aucun numéro à taper : les tickets de CE client, reconnaissables.
    expect(screen.queryByRole('spinbutton')).toBeNull()
    expect(savApi.getTickets).toHaveBeenCalledWith(expect.objectContaining({ client: 9, ouvert: 'tous', annule: 'sans' }))
    expect(champ).toHaveTextContent(/SAV-2026-10-0042 · En cours · .*2026 · Onduleur arrêté/)
    fireEvent.change(champ, { target: { value: '77' } })
    fireEvent.click(screen.getAllByRole('button', { name: /Confirmer/ })[0])
    await waitFor(() => expect(portailApi.admin.demandesTicket.prendreEnCharge)
      .toHaveBeenCalledWith(3, { ticket_id: 77 }))
  })

  it("affiche le lien vers le ticket SAV réellement lié par le serveur", async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({
      data: enveloppe([{
        id: 4, client_id: 2, chantier_id: null, sujet: 'Coupure onduleur',
        statut: 'prise_en_charge', ticket_id: 55, ticket_reference: 'SAV-202612-0004', client_nom: 'Omar Tazi', chantier_nom: 'Omar Tazi (CHT-7)', date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    renderPage(<DemandesTicketPortailAdmin />)
    const liens = await screen.findAllByRole('link', { name: /Voir le ticket SAV SAV-202612-0004/ })
    expect(liens[0]).toHaveAttribute('href', '/sav?id=55')
    expect(screen.getAllByText('Omar Tazi (CHT-7)').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/#\d/)
  })
})

describe('ADOC32 — toutes les pages (demandes de ticket)', () => {
  it('60 lignes sur deux pages', async () => {
    portailApi.admin.demandesTicket.liste.mockImplementation(pagine(60, (n) => ({ id: n, client_id: 5, chantier_id: null, sujet: `Demande ${n}`, statut: 'soumise', ticket_id: null, date_creation: '2026-08-01T08:00:00Z' })))
    renderPage(<DemandesTicketPortailAdmin />)
    expect((await screen.findAllByText('1–25 sur 60')).length).toBeGreaterThan(0)
    expect(portailApi.admin.demandesTicket.liste).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
  })
})

describe('ADOC118 — modifier le ticket lié', () => {
  it('modifier le ticket lié', async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({
      data: enveloppe([{
        id: 8, client_id: 2, chantier_id: null, sujet: 'Mauvais ticket',
        statut: 'prise_en_charge', ticket_id: 55, ticket_reference: 'SAV-202612-0004', client_nom: 'Omar Tazi', chantier_nom: 'Omar Tazi (CHT-7)', date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    portailApi.admin.demandesTicket.lierTicket.mockResolvedValue({
      data: {
        id: 8, client_id: 2, chantier_id: null, sujet: 'Mauvais ticket',
        statut: 'prise_en_charge', ticket_id: 56, date_creation: '2026-08-01T08:00:00Z',
      },
    })
    savApi.getTickets.mockResolvedValue({ data: enveloppe([{ ...TICKET, id: 55 }, { ...TICKET, id: 56 }]) })
    renderPage(<DemandesTicketPortailAdmin />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'Modifier le ticket lié' }))[0])
    const champ = (await screen.findAllByLabelText(/^Ticket SAV à lier/))[0]
    expect(champ).toHaveValue('55')
    fireEvent.change(champ, { target: { value: '56' } })
    fireEvent.click(screen.getAllByRole('button', { name: /Confirmer/ })[0])
    await waitFor(() => expect(portailApi.admin.demandesTicket.lierTicket)
      .toHaveBeenCalledWith(8, { ticket_id: 56 }))
    expect(portailApi.admin.demandesTicket.prendreEnCharge).not.toHaveBeenCalled()
  })

  it("ne propose pas la modification sur une demande résolue", async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({
      data: enveloppe([{
        id: 9, client_id: 2, chantier_id: null, sujet: 'Close',
        statut: 'resolue', ticket_id: 55, ticket_reference: 'SAV-202612-0004', client_nom: 'Omar Tazi', chantier_nom: 'Omar Tazi (CHT-7)', date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    renderPage(<DemandesTicketPortailAdmin />)
    await screen.findAllByRole('link', { name: /Voir le ticket SAV SAV-202612-0004/ })
    expect(screen.queryAllByRole('button', { name: 'Modifier le ticket lié' })).toHaveLength(0)
  })
})

describe('PortailAdminPage — l’onglet de la notification (NT-10)', () => {
  const ouvrir = (adresse) => render(
    <Provider store={configureStore({ reducer: { auth: (state = { role: 'admin', permissions: [] }) => state } })}>
      <MemoryRouter initialEntries={[adresse]}><ThemeProvider><PortailAdminPage /></ThemeProvider></MemoryRouter>
    </Provider>,
  )

  it('ouvre « Demandes de ticket », pas « Comptes d’accès »', async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({ data: enveloppe([]) })
    ouvrir('/portail/administration?onglet=demandes-ticket')
    expect(screen.getByRole('tab', { name: 'Demandes de ticket' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(portailApi.admin.demandesTicket.liste).toHaveBeenCalled())
  })

  it('un onglet inconnu retombe sur « À traiter »', () => {
    ouvrir('/portail/administration?onglet=inconnu')
    expect(screen.getByRole('tab', { name: 'À traiter' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('PT-36 — choisir le ticket dans une liste', () => {
  const demande = { id: 3, client_id: 9, chantier_id: null, sujet: 'Fuite', statut: 'soumise', ticket_id: null, date_creation: '2026-08-01T08:00:00Z' }
  it('client sans ticket : la page dit où le créer ; lecture ratée : elle se relance', async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({ data: enveloppe([demande]) })
    savApi.getTickets.mockRejectedValueOnce(new Error('500')).mockResolvedValue({ data: enveloppe([]) })
    renderPage(<DemandesTicketPortailAdmin />)
    fireEvent.click((await screen.findAllByRole('button', { name: /Prendre en charge/ }))[0])
    fireEvent.click((await screen.findAllByRole('button', { name: 'Réessayer' }))[0])
    expect((await screen.findAllByRole('link', { name: /créez-le dans Après-vente/ }))[0]).toHaveAttribute('href', '/sav')
    expect(screen.getAllByRole('button', { name: /Confirmer/ })[0]).toBeDisabled()
  })
})

describe('F2 — le texte du client', () => {
  it('se lit en entier, lignes gardées', async () => {
    portailApi.admin.demandesTicket.liste.mockResolvedValue({ data: enveloppe([bureau.exemple]) })
    renderPage(<DemandesTicketPortailAdmin />)
    const texte = (await screen.findAllByText(/de l’eau coule/))[0]
    expect(texte.textContent).toBe(bureau.exemple.description)
    expect(texte.className).toContain('whitespace-pre-wrap')
  })
})
