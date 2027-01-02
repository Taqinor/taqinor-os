import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'

/* WIR29 — bouton « Planifier une intervention en un clic » sur le détail du
   ticket SAV : POST tickets/{id}/planifier-intervention/ (installations
   services côté serveur), formulaire manuel conservé en option. savApi + api
   (axios direct) + installationsApi mockés — aucun réseau réel. */

vi.mock('../../features/sav/store/ticketsSlice', async (importOriginal) =>
  (await import('./__tests__/ticketDetailTestKit')).ticketsSliceNoopMock(importOriginal))

vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailTestKit')).savApiDetailMock({
  getTicket: vi.fn(() => Promise.resolve({ data: {} })),
}))

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(() => Promise.resolve({ data: [] })),
    post: vi.fn(() => Promise.resolve({ data: { intervention_id: 77, ticket_statut: 'planifie' } })),
  },
}))

vi.mock('../../api/installationsApi', async () => (await import('./__tests__/ticketDetailTestKit')).installationsApiVideMock())

import { TicketDetail } from '../../components/sav/TicketDetail'
import { renderTicketDetail } from './__tests__/ticketDetailTestKit'
import api from '../../api/axios'
import savApi from '../../api/savApi'
import userEvent from '@testing-library/user-event'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const renderDetail = (ticket, opts) => renderTicketDetail(TicketDetail, ticket, opts)

const baseTicket = {
  id: 1, reference: 'SAV-1', statut: 'nouveau', type: 'correctif',
  priorite: 'normale', sous_garantie: 'non', sous_garantie_effectif: 'non',
  couverture: 'a_determiner', devis_id_ext: null, facture_id_ext: null,
  installation: 12, installation_reference: 'CH-2026-07-0001',
}

describe('TicketDetail — WIR29 planification en un clic', () => {
  it('affiche le bouton one-click à côté du formulaire manuel conservé', async () => {
    renderDetail(baseTicket)
    expect(await screen.findByRole('button', { name: /Planifier une intervention en un clic/ }))
      .toBeInTheDocument()
    // Le formulaire manuel reste disponible en option.
    expect(screen.getByRole('button', { name: /Ajouter une intervention/ })).toBeInTheDocument()
  })

  it('crée l\'intervention pré-remplie via POST planifier-intervention', async () => {
    renderDetail(baseTicket)
    const btn = await screen.findByRole('button', { name: /Planifier une intervention en un clic/ })
    fireEvent.click(btn)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/sav/tickets/1/planifier-intervention/'))
  })
})

describe('TicketDetail — D1 message après une réouverture', () => {
  it('ticket rouvert : le brouillon « demande rouverte » est proposé', async () => {
    const rouvert = { ...baseTicket, statut: 'nouveau' }
    savApi.reouvrirTicket = vi.fn(() => Promise.resolve({ data: rouvert }))
    savApi.getMessageClient = vi.fn(() => Promise.resolve({
      data: { texte: 'Votre demande SAV-1 est rouverte.', lien_wa: 'https://wa.me/212600000000' } }))
    const user = userEvent.setup()
    renderDetail({ ...baseTicket, statut: 'resolu', statuts_suivants: ['nouveau', 'cloture'] })
    await user.click(await screen.findByRole('combobox', { name: 'Statut' }))
    await user.click(await screen.findByRole('option', { name: 'Nouveau' }))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    const boite = await screen.findByRole('dialog', { name: 'Message « demande rouverte » prêt' })
    expect(boite).toHaveTextContent('Votre demande SAV-1 est rouverte.')
    expect(savApi.getMessageClient).toHaveBeenCalledWith(1, { cas: 'rouverte' })
  }, 60000)
})

describe('TicketDetail — D18 rendez-vous : prévenir le client', () => {
  const PRET = { texte: 'Passage le vendredi 6 mars 2099.', lien_wa: 'https://wa.me/212600000000' }
  const TICKET = { ...baseTicket, statut: 'planifie', statuts_suivants: ['en_cours'], date_tournee: '2099-03-04' }

  it('date déplacée : avant, après, case cochée ; décochée, aucun message', async () => {
    savApi.replanifierTicket = vi.fn(() => Promise.resolve({ data: { ...TICKET, date_tournee: '2099-03-06' } }))
    savApi.getMessageClient = vi.fn(() => Promise.resolve({ data: PRET }))
    savApi.traceMessageClient = vi.fn()
    const user = userEvent.setup()
    renderDetail(TICKET)
    fireEvent.change(await screen.findByLabelText('Date de tournée'), { target: { value: '2099-03-06' } })
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    const boite = await screen.findByRole('dialog', { name: 'Message « rendez-vous déplacé » prêt' })
    expect(savApi.getMessageClient).toHaveBeenCalledWith(1, { cas: 'rdv_deplace', ancienne_date: '2099-03-04' })
    expect(boite).toHaveTextContent('Avant04/03/2099')
    expect(boite).toHaveTextContent('Après06/03/2099')
    const case_ = within(boite).getByRole('checkbox', { name: 'Prévenir le client' })
    expect(case_).toBeChecked()
    expect(boite).toHaveTextContent(PRET.texte)
    await user.click(case_)
    expect(boite).not.toHaveTextContent(PRET.texte)
    expect(within(boite).queryByRole('button', { name: 'Envoyer sur WhatsApp' })).toBeNull()
    await user.click(within(boite).getByText('Fermer', { selector: 'button' }))
    expect(screen.queryByRole('dialog', { name: /Message/ })).toBeNull()
    expect(savApi.traceMessageClient).not.toHaveBeenCalled()
  }, 60000)

  it('date vidée puis « Mettre à jour » : retirée, et le message d’annulation est proposé', async () => {
    savApi.replanifierTicket = vi.fn(() => Promise.resolve({ data: { ...TICKET, date_tournee: null } }))
    savApi.getMessageClient = vi.fn(() => Promise.resolve({ data: PRET }))
    const user = userEvent.setup()
    renderDetail(TICKET)
    fireEvent.change(await screen.findByLabelText('Date de tournée'), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await screen.findByRole('dialog', { name: 'Message « rendez-vous annulé » prêt' })
    expect(savApi.replanifierTicket).toHaveBeenCalledWith(1, null)
    expect(savApi.getMessageClient).toHaveBeenCalledWith(1, { cas: 'rdv_annule', ancienne_date: '2099-03-04' })
  }, 60000)

  it('ticket annulé avec une date à venir : le message d’annulation est proposé', async () => {
    savApi.annulerTicket = vi.fn(() => Promise.resolve({ data: {} }))
    savApi.getTicket = vi.fn(() => Promise.resolve({ data: { ...TICKET, annule: true } }))
    savApi.getMessageClient = vi.fn(() => Promise.resolve({ data: PRET }))
    const user = userEvent.setup()
    renderDetail(TICKET)
    await user.click(await screen.findByRole('button', { name: 'Annuler le ticket' }))
    const confirmation = await screen.findByRole('alertdialog')
    await user.type(within(confirmation).getByRole('textbox'), 'Doublon')
    await user.click(within(confirmation).getByRole('button', { name: 'Annuler le ticket' }))
    expect(await screen.findByRole('dialog', { name: 'Message « rendez-vous annulé » prêt' })).toBeInTheDocument()
    expect(savApi.getMessageClient).toHaveBeenCalledWith(1, { cas: 'rdv_annule', ancienne_date: '2099-03-04' })
  }, 60000)

  it('message retenu la nuit : il se reprend depuis « Suivi client »', async () => {
    savApi.getMessageClient = vi.fn(() => Promise.resolve({ data: PRET }))
    const user = userEvent.setup()
    renderDetail(TICKET)
    await user.click(await screen.findByText('Suivi client & SLA'))
    await user.click(await screen.findByRole('button', { name: 'Message « rendez-vous posé »' }))
    expect(await screen.findByRole('dialog', { name: 'Message « rendez-vous posé » prêt' })).toBeInTheDocument()
  }, 60000)

  it('hors des heures ouvrées : « Suivi client » garde le message en vue, sans bouton', async () => {
    savApi.getMessageClient = vi.fn(() => Promise.resolve({ data: { texte: '', code: 'nuit', raison: 'Trop tard.' } }))
    const user = userEvent.setup()
    renderDetail(TICKET)
    await user.click(await screen.findByText('Suivi client & SLA'))
    expect(await screen.findByText(/^Message « rendez-vous posé » en attente/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Message « rendez-vous posé »' })).toBeNull()
  }, 60000)
})
