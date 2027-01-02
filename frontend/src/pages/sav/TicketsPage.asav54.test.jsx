import { describe, it, expect, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'

// ASAV54 — l'assistant de résolution/clôture s'ouvre au passage à « Résolu »
// sans cause/remède ; la cause se saisit aussi à la fiche ; trois tickets de
// même cause sur le même équipement donnent un regroupement suggéré
// (calcul serveur simulé : produit/équipement + cause, seuil 3).

const serveur = vi.hoisted(() => ({
  tickets: {
    1: { id: 1, reference: 'SAV-1', statut: 'en_cours', equipement: 977, cause: null, remede: null },
    2: { id: 2, reference: 'SAV-2', statut: 'nouveau', equipement: 977, cause: null, remede: null },
    3: { id: 3, reference: 'SAV-3', statut: 'nouveau', equipement: 977, cause: null, remede: null },
    4: { id: 4, reference: 'SAV-4', statut: 'resolu', equipement: 978, cause: null, remede: null },
    5: { id: 5, reference: 'SAV-5', statut: 'en_cours', type: 'correctif', priorite: 'normale', equipement: 979, cause: null, remede: null },
    6: { id: 6, reference: 'SAV-6', statut: 'resolu', type: 'correctif', priorite: 'normale', equipement: 980, cause: null, remede: null },
    7: { id: 7, reference: 'SAV-7', statut: 'en_cours', statuts_suivants: ['resolu', 'planifie'], type: 'correctif', priorite: 'normale', equipement: 981, cause: null, remede: null },
    8: { id: 8, reference: 'SAV-8', statut: 'resolu', statuts_suivants: ['cloture', 'en_cours'], type: 'correctif', priorite: 'normale', equipement: 982, cause: null, remede: null },
    10: { id: 10, reference: 'SAV-10', statut: 'en_cours', statuts_suivants: ['resolu', 'planifie'], type: 'correctif', priorite: 'normale', equipement: 984, cause: null, remede: null },
    11: { id: 11, reference: 'SAV-11', statut: 'nouveau', statuts_suivants: ['planifie', 'en_cours'], type: 'correctif', priorite: 'normale', equipement: 985, cause: null, remede: null },
    9: { id: 9, reference: 'SAV-9', statut: 'cloture', statuts_suivants: ['en_cours'], type: 'correctif', priorite: 'normale', equipement: 983, cause: null, remede: null },
  },
  journal: [],
}))
const regroupements = () => {
  const par = {}
  for (const t of Object.values(serveur.tickets)) {
    if (!t.cause) continue
    const k = `${t.equipement}:${t.cause}`
    par[k] = (par[k] ?? 0) + 1
  }
  return Object.values(par).filter((n) => n >= 3)
}

vi.mock('../../features/sav/store/ticketsSlice', async (io) => (await import('./__tests__/ticketDetailMocks.js')).ticketsSliceMock(await io(), ({ id, data }) => {
  serveur.journal.push(`PATCH ${id}`)
  serveur.tickets[id] = { ...serveur.tickets[id], ...data }
  return serveur.tickets[id]
}))
vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailMocks.js')).savApiMock({
  getTicket: vi.fn((id) => Promise.resolve({ data: serveur.tickets[id] })),
  getCausesDefaillance: vi.fn(() => Promise.resolve({ data: [{ id: 11, nom: 'Surchauffe' }, { id: 12, nom: 'Câblage' }] })),
  getRemedesDefaillance: vi.fn(() => Promise.resolve({ data: [{ id: 21, nom: 'Remplacement ventilateur' }] })),
  resoudreTicket: vi.fn((id, corps) => {
    serveur.journal.push(`POST resoudre ${id}`)
    serveur.tickets[id] = { ...serveur.tickets[id], ...corps, statut: 'resolu' }
    return Promise.resolve({ data: serveur.tickets[id] })
  }),
  reglerADistanceTicket: vi.fn((id, corps) => {
    serveur.journal.push(`POST regler-a-distance ${id}`)
    serveur.tickets[id] = { ...serveur.tickets[id], ...corps, statut: 'resolu', canal_resolution: 'a_distance' }
    return Promise.resolve({ data: serveur.tickets[id] })
  }),
  updateTicket: vi.fn((id, data) => {
    serveur.journal.push(`PATCH-wizard ${id}`)
    serveur.tickets[id] = { ...serveur.tickets[id], ...data }
    return Promise.resolve({ data: serveur.tickets[id] })
  }),
  lienClientTicket: vi.fn(() => Promise.resolve({ data: { url: 'https://x.test/s' } })),
  cloturerTicket: vi.fn((id, corps) => {
    serveur.journal.push(`POST cloturer ${id}${corps?.sans_facture ? ' sans_facture' : ''}`)
    if (!corps?.sans_facture) {
      return Promise.reject({ response: { status: 409, data: {
        code: 'ticket_non_facture', detail: 'Impossible de clôturer : ticket facturable sans facture.' } } })
    }
    serveur.tickets[id] = { ...serveur.tickets[id], statut: 'cloture' }
    return Promise.resolve({ data: serveur.tickets[id] })
  }),
}))
vi.mock('../../api/axios', async () => (await import('./__tests__/ticketDetailMocks.js')).axiosMock())
vi.mock('../../api/installationsApi', async () => (await import('./__tests__/ticketDetailMocks.js')).installationsApiMock())

import { TicketDetail } from '../../components/sav/TicketDetail'
import savApi from '../../api/savApi'
import installationsApi from '../../api/installationsApi'
import { ticketStore } from './__tests__/ticketDetailMocks.js'

function rendre(id) {
  return render(<Provider store={ticketStore('responsable')}><MemoryRouter>
    <TicketDetail ticket={{ ...serveur.tickets[id], type: 'correctif', priorite: 'normale',
      sous_garantie: 'non', sous_garantie_effectif: 'non', couverture: 'a_determiner',
      devis_id_ext: null, facture_id_ext: null, instructions: '' }}
      onClose={() => {}} onSaved={() => {}} />
  </MemoryRouter></Provider>)
}

/** Remplir cause et remède dans l'assistant, puis son bouton principal. */
async function terminer(bouton, assistant) {
  const zone = within(assistant ?? await screen.findByRole('region', { name: 'Assistant de clôture' }))
  fireEvent.click(await zone.findByRole('button', { name: 'Surchauffe' }))
  fireEvent.click(await zone.findByRole('button', { name: 'Remplacement ventilateur' }))
  fireEvent.click(zone.getByRole('button', { name: bouton }))
}

describe('TicketDetail — ASAV54 assistant de résolution + cause à la fiche', () => {
  it('résolution par l\'assistant, puis cause saisie sur deux fiches : un regroupement apparaît', async () => {
    const user = userEvent.setup()

    // Ticket 1 : « Résolu » ouvre l'assistant, qui enregistre cause + remède.
    rendre(1)
    await screen.findByText('Ticket SAV — SAV-1', { exact: false })
    const statut = screen.getAllByRole('combobox').find((c) => c.textContent === 'En cours')
    await user.click(statut)
    await user.click(await screen.findByRole('option', { name: 'Résolu' }))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    expect(await screen.findByRole('region', { name: 'Assistant de clôture' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Surchauffe' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remplacement ventilateur' }))
    fireEvent.click(screen.getByRole('button', { name: 'Résoudre le ticket' }))
    await waitFor(() => expect(serveur.tickets[1].cause).toBe(11))
    expect(serveur.journal.slice(0, 2)).toEqual(['POST resoudre 1'])
    expect(serveur.tickets[1].remede).toBe(21)
    // Le lien d'enquête préparé reste visible et copiable assistant fermé.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Assistant de clôture' })).not.toBeInTheDocument())
    expect(await screen.findByText('https://x.test/s')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Copier le lien d'enquête" }))
    expect(await navigator.clipboard.readText()).toBe('https://x.test/s')
    cleanup()

    // Tickets 2 et 3 : la cause se renseigne sur la fiche.
    for (const id of [2, 3]) {
      rendre(id)
      await screen.findByText(`Ticket SAV — SAV-${id}`, { exact: false })
      await waitFor(() => expect(screen.getByRole('combobox', { name: 'Cause (fiche)' })).toBeInTheDocument())
      await user.click(screen.getByRole('combobox', { name: 'Cause (fiche)' }))
      await user.click(await screen.findByRole('option', { name: 'Surchauffe' }))
      await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
      await waitFor(() => expect(serveur.tickets[id].cause).toBe(11))
      cleanup()
    }
    expect(regroupements()).toHaveLength(1)
  }, 180000)

  it('ACSV105 — clôture refusée (non facturé) : le forçage motivé est offert, la cause saisie est gardée', async () => {
    const user = userEvent.setup()
    rendre(4)
    await screen.findByText('Ticket SAV — SAV-4', { exact: false })
    const statut = screen.getAllByRole('combobox').find((c) => c.textContent === 'Résolu')
    await user.click(statut)
    await user.click(await screen.findByRole('option', { name: 'Clôturé' }))
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await terminer('Clôturer le ticket')
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer la saisie, puis clôturer sans facture' }))
    const bloc = await screen.findByTestId('cloture-sans-facture')
    expect(screen.queryByRole('region', { name: 'Assistant de clôture' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Motif de la clôture sans facture'), { target: { value: 'Geste commercial' } })
    fireEvent.click(within(bloc).getByRole('button', { name: 'Clôturer sans facture' }))
    await waitFor(() => expect(serveur.tickets[4].statut).toBe('cloture'))
    expect(serveur.tickets[4].cause).toBe(11)
  }, 60000)

  it('XS-S6 — les autres saisies partent à l\'ouverture de l\'assistant, et sa cause n\'est pas écrasée', async () => {
    const user = userEvent.setup()
    rendre(5)
    await screen.findByText('Ticket SAV — SAV-5', { exact: false })
    const choisir = async (courant, option) => {
      await user.click(screen.getAllByRole('combobox').find((c) => c.textContent === courant))
      await user.click(await screen.findByRole('option', { name: option }))
    }
    await choisir('Normale', 'Urgente')
    await user.click(screen.getByRole('combobox', { name: 'Cause (fiche)' }))
    await user.click(await screen.findByRole('option', { name: 'Câblage' }))
    await choisir('En cours', 'Résolu')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    const assistant = await screen.findByRole('region', { name: 'Assistant de clôture' })
    expect(serveur.tickets[5].priorite).toBe('urgente')
    // L'assistant part de la cause choisie à la fiche.
    expect(await within(assistant).findByRole('button', { name: 'Câblage' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(assistant).getByRole('button', { name: 'Surchauffe' }))
    fireEvent.click(await within(assistant).findByRole('button', { name: 'Remplacement ventilateur' }))
    fireEvent.click(within(assistant).getByRole('button', { name: 'Résoudre le ticket' }))
    await waitFor(() => expect(assistant).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(serveur.journal.filter((l) => l === 'PATCH 5')).toHaveLength(2))
    expect(serveur.tickets[5].cause).toBe(11)
  }, 120000)

  it('XS-S6 — « Clôturer sans facture » envoie aussi les saisies faites après le refus', async () => {
    const user = userEvent.setup()
    rendre(6)
    await screen.findByText('Ticket SAV — SAV-6', { exact: false })
    const choisir = async (courant, option) => {
      await user.click(screen.getAllByRole('combobox').find((c) => c.textContent === courant))
      await user.click(await screen.findByRole('option', { name: option }))
    }
    await choisir('Résolu', 'Clôturé')
    await user.click(screen.getByRole('button', { name: 'Mettre à jour' }))
    await terminer('Clôturer le ticket')
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer la saisie, puis clôturer sans facture' }))
    const bloc = await screen.findByTestId('cloture-sans-facture')
    await choisir('Normale', 'Urgente')
    fireEvent.change(screen.getByLabelText('Motif de la clôture sans facture'), { target: { value: 'Geste commercial' } })
    fireEvent.click(within(bloc).getByRole('button', { name: 'Clôturer sans facture' }))
    await waitFor(() => expect(serveur.tickets[6].statut).toBe('cloture'))
    expect(serveur.tickets[6].priorite).toBe('urgente')
  }, 120000)

  it('XS-S5 — « Résoudre » dans l\'en-tête : les saisies partent d\'abord, l\'assistant s\'ouvre, la fiche est relue', async () => {
    const user = userEvent.setup()
    rendre(7)
    await screen.findByText('Ticket SAV — SAV-7', { exact: false })
    const entete = screen.getByRole('region', { name: 'Décision' })
    await user.click(within(entete).getByRole('combobox', { name: 'Priorité' }))
    await user.click(await screen.findByRole('option', { name: 'Urgente' }))
    await user.click(within(entete).getByRole('button', { name: 'Résoudre' }))
    const assistant = await screen.findByRole('region', { name: 'Assistant de clôture' })
    expect(serveur.tickets[7].priorite).toBe('urgente')
    expect(serveur.tickets[7].statut).toBe('en_cours')
    savApi.getTicketPieces.mockClear()
    savApi.getTicketPiecesUnifiees.mockClear()
    installationsApi.getInterventions.mockClear()
    fireEvent.click(await within(assistant).findByRole('button', { name: 'Surchauffe' }))
    fireEvent.click(await within(assistant).findByRole('button', { name: 'Remplacement ventilateur' }))
    installationsApi.getInterventions.mockClear()
    fireEvent.click(within(assistant).getByRole('button', { name: 'Résoudre le ticket' }))
    await waitFor(() => expect(assistant).not.toBeInTheDocument())
    expect(serveur.tickets[7].statut).toBe('resolu')
    await waitFor(() => expect(savApi.getTicketPieces).toHaveBeenCalled())
    expect(savApi.getTicketPiecesUnifiees).toHaveBeenCalled()
    expect(installationsApi.getInterventions).toHaveBeenCalled()
  }, 120000)

  it('XS-S5 — le bouton direct suit la transition permise : « Clôturer » si résolu, rien si clôturé', async () => {
    const user = userEvent.setup()
    rendre(8)
    await screen.findByText('Ticket SAV — SAV-8', { exact: false })
    expect(screen.queryByRole('button', { name: 'Résoudre' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clôturer' }))
    const assistant = await screen.findByRole('region', { name: 'Assistant de clôture' })
    expect(within(assistant).getByRole('button', { name: 'Clôturer le ticket' })).toBeInTheDocument()
    cleanup()
    rendre(9)
    await screen.findByText('Ticket SAV — SAV-9', { exact: false })
    expect(screen.queryByRole('button', { name: 'Résoudre' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clôturer' })).not.toBeInTheDocument()
  }, 120000)

  it('XS-F24 — « Réglé à distance » ouvre la résolution avec « À distance » déjà choisi', async () => {
    const user = userEvent.setup()
    rendre(10)
    await screen.findByText('Ticket SAV — SAV-10', { exact: false })
    await user.click(screen.getByRole('button', { name: 'Réglé à distance' }))
    const assistant = await screen.findByRole('region', { name: 'Assistant de clôture' })
    expect(within(assistant).getByRole('button', { name: 'À distance' })).toHaveAttribute('aria-pressed', 'true')
    await terminer('Résoudre le ticket', assistant)
    await waitFor(() => expect(serveur.tickets[10].canal_resolution).toBe('a_distance'))
    expect(serveur.tickets[10].statut).toBe('resolu')
  }, 120000)

  it('D21 — « Réglé à distance » dès « Nouveau » : un seul geste au serveur', async () => {
    // Les appels des tests précédents ne comptent pas.
    savApi.resoudreTicket.mockClear()
    const user = userEvent.setup()
    rendre(11)
    await screen.findByText('Ticket SAV — SAV-11', { exact: false })
    await user.click(screen.getByRole('button', { name: 'Réglé à distance' }))
    const assistant = await screen.findByRole('region', { name: 'Assistant de clôture' })
    await terminer('Résoudre le ticket', assistant)
    await waitFor(() => expect(serveur.tickets[11].statut).toBe('resolu'))
    expect(savApi.reglerADistanceTicket).toHaveBeenCalledTimes(1)
    expect(savApi.resoudreTicket).not.toHaveBeenCalled()
    expect(serveur.journal).toContain('POST regler-a-distance 11')
  }, 120000)

  it('XS-F24 — pas de « Réglé à distance » quand la résolution n\'est pas permise, et « Résoudre » propose « Sur site »', async () => {
    const user = userEvent.setup()
    rendre(9)
    await screen.findByText('Ticket SAV — SAV-9', { exact: false })
    expect(screen.queryByRole('button', { name: 'Réglé à distance' })).not.toBeInTheDocument()
    cleanup()
    serveur.tickets[7] = { ...serveur.tickets[7], statut: 'en_cours' }
    rendre(7)
    await screen.findByText('Ticket SAV — SAV-7', { exact: false })
    await user.click(screen.getByRole('button', { name: 'Résoudre' }))
    const assistant = await screen.findByRole('region', { name: 'Assistant de clôture' })
    expect(within(assistant).getByRole('button', { name: 'Sur site' })).toHaveAttribute('aria-pressed', 'true')
  }, 120000)
})
