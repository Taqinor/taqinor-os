import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import CONTRAT from '../../../../backend/django_core/apps/sav/contract_samples/ticket_detail.json'

// ASAV45 — bandeau et sélecteur lisent la garantie EFFECTIVE servie par le
// serveur (contrat ticket_detail.json), sans recalcul local sur la date
// constructeur.

vi.mock('../../features/sav/store/ticketsSlice', async (io) => (await import('./__tests__/ticketDetailMocks.js')).ticketsSliceMock(await io()))
vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailMocks.js')).savApiMock({
  // D3 — trois lignes « qui paie ? » servies pour la fiche ticket.
  getTicketCouverture: vi.fn(() => Promise.resolve({ data: {
    date_reference: '2026-12-29', ticket: { id: 1, reference: 'SAV-1' }, peut_decider: false,
    lignes: [
      { ligne: 'materiel', verdict: 'couvert', fin: '2031-03-14', source: 'Garantie de l’équipement' },
      { ligne: 'main_oeuvre', verdict: 'a_confirmer', fin: null, source: 'Garantie de pose' },
      { ligne: 'deplacement', verdict: 'payant', fin: '2026-01-05', source: 'Contrat de maintenance' },
    ] } })),
}))
vi.mock('../../api/axios', async () => (await import('./__tests__/ticketDetailMocks.js')).axiosMock())
vi.mock('../../api/installationsApi', async () => (await import('./__tests__/ticketDetailMocks.js')).installationsApiMock())

import savApi from '../../api/savApi'
import { TicketDetail } from '../../components/sav/TicketDetail'
import { ticketStore } from './__tests__/ticketDetailMocks.js'

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-09T10:00:00')) })
afterEach(() => { cleanup(); vi.useRealTimers() })

function renderDetail(ticket) {
  return render(<Provider store={ticketStore('responsable')}><MemoryRouter>
    <TicketDetail ticket={{ ...CONTRAT.exemple, type: 'correctif', description: '',
      sous_garantie: 'a_determiner', couverture: 'a_determiner', devis_id_ext: null,
      facture_id_ext: null, instructions: '', ...ticket }}
      onClose={() => {}} onSaved={() => {}} />
  </MemoryRouter></Provider>)
}

describe('TicketDetail — ASAV45 garantie effective servie', () => {
  it('a : constructeur absent, légale servie → sélecteur « Oui » et bandeau légal', async () => {
    renderDetail({ equipement_fin_garantie: null,
      equipement_fin_garantie_effective: '2027-02-10', sous_garantie_effectif: 'oui' })
    expect((await screen.findAllByText(/Garantie jusqu'au 10\/02\/2027 \(légale\)/)).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('combobox').some((c) => c.textContent === 'Oui')).toBe(true)
  })

  it('b : constructeur expiré mais légale en cours → pas de « Garantie expirée »', async () => {
    renderDetail({ equipement_fin_garantie: '2026-08-09',
      equipement_fin_garantie_effective: '2026-12-12', sous_garantie_effectif: 'oui' })
    expect((await screen.findAllByText(/Garantie jusqu'au 12\/12\/2026 \(légale\)/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Garantie expirée/)).toBeNull()
    expect(screen.getAllByRole('combobox').some((c) => c.textContent === 'Oui')).toBe(true)
  })

  it('ASAV117 — garantie de chantier à confirmer affichée', async () => {
    const { sous_garantie_effectif, sous_garantie_effectif_display } = CONTRAT.exemple_sans_equipement
    renderDetail({ equipement: null, equipement_fin_garantie: null,
      equipement_fin_garantie_effective: null, sous_garantie_effectif, sous_garantie_effectif_display })
    expect((await screen.findAllByText(/Sous garantie : À confirmer \(garantie de chantier\)/)).length).toBeGreaterThan(0)
  })
})

describe('TicketDetail — résolu sans cause ni remède', () => {
  it('le bandeau le dit et « Renseigner » ouvre la section', async () => {
    renderDetail({ statut: 'resolu', cause: null, remede: null, a_renseigner: ['cause', 'remede'] })
    expect(await screen.findByText('Cause et remède à renseigner avant clôture')).toBeInTheDocument()
    const section = document.getElementById('sav-cause-remede')
    expect(section.open).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Renseigner' }))
    expect(section.open).toBe(true)
    expect(screen.getByRole('combobox', { name: 'Cause (fiche)' })).toHaveFocus()
  })

  it('un seul manque est nommé seul ; rien ne manque : aucun bandeau', async () => {
    renderDetail({ statut: 'resolu', a_renseigner: ['remede'] })
    expect(await screen.findByText('Remède à renseigner avant clôture')).toBeInTheDocument()
    cleanup()
    renderDetail({ statut: 'resolu', a_renseigner: [] })
    await screen.findByText('Suivi client & SLA')
    expect(screen.queryByText(/à renseigner avant clôture/)).toBeNull()
  })
})

describe('TicketDetail — ASAV110 mise en attente réservée aux tickets ouverts', () => {
  const MISE_EN_ATTENTE = { name: 'Mettre en attente' }
  const REPRISE = { name: 'Réponse reçue' }

  it('un ticket résolu n\'offre ni « On attend » ni bouton d\'attente', async () => {
    renderDetail({ statut: 'resolu', en_attente_client: false, attente_motif: null })
    await screen.findByText('Suivi client & SLA')
    expect(screen.queryByRole('combobox', { name: 'On attend' })).toBeNull()
    expect(screen.queryByRole('button', MISE_EN_ATTENTE)).toBeNull()
    expect(screen.queryByRole('button', REPRISE)).toBeNull()
  })

  it('un ticket annulé n\'offre aucun bouton d\'attente', async () => {
    renderDetail({ statut: 'en_cours', annule: true, en_attente_client: false, attente_motif: null })
    await screen.findByText('Suivi client & SLA')
    expect(screen.queryByRole('button', MISE_EN_ATTENTE)).toBeNull()
  })

  it('un ticket encore en pause garde son bouton de reprise', async () => {
    renderDetail({ statut: 'resolu', en_attente_client: true, attente_depuis: '2026-10-06' })
    expect(await screen.findByRole('button', REPRISE)).not.toBeNull()
    expect(screen.queryByRole('button', MISE_EN_ATTENTE)).toBeNull()
  })
})

describe('TicketDetail — D5 mettre en attente avec un motif et une date', () => {
  const OUVERT = { statut: 'en_cours', annule: false, en_attente_client: false,
    attente_motif: null, attente_retour_le: null }
  const DELAI_COURT = 'Le délai continue. Il ne s\'arrête que quand on attend le client.'
  const ARRET = 'Le délai du client est arrêté.'

  afterEach(() => { delete savApi.attenteClientTicket; delete savApi.reprendreTicket })

  it('rien n\'est prérempli ; motif et date sont envoyés, puis affichés', async () => {
    const user = userEvent.setup()
    savApi.attenteClientTicket = vi.fn(() => Promise.resolve({ data: { ...CONTRAT.exemple,
      ...OUVERT, attente_motif: 'piece', attente_retour_le: '2026-10-16' } }))
    renderDetail(OUVERT)
    const bouton = await screen.findByRole('button', { name: 'Mettre en attente' })
    const date = screen.getByLabelText('Revoir le')
    expect(date.value).toBe('')
    expect(bouton).toBeDisabled()
    expect(screen.getByText(DELAI_COURT)).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'On attend' }))
    await user.click(await screen.findByRole('option', { name: 'Pièce' }))
    expect(bouton).toBeDisabled()
    fireEvent.change(date, { target: { value: '2026-10-16' } })
    await user.click(bouton)
    expect(savApi.attenteClientTicket).toHaveBeenCalledWith(
      CONTRAT.exemple.id, { motif: 'piece', retour_le: '2026-10-16' })
    expect(await screen.findByText('On attend : Pièce')).toBeInTheDocument()
    expect(screen.getByText('Revoir le vendredi 16 octobre')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pièce reçue' })).toBeInTheDocument()
  }, 60000)

  it('attente client : le délai est arrêté, la reprise est nommée', async () => {
    const user = userEvent.setup()
    savApi.reprendreTicket = vi.fn(() => Promise.resolve({ data: { ...CONTRAT.exemple, ...OUVERT } }))
    renderDetail({ ...OUVERT, en_attente_client: true, attente_motif: 'client',
      attente_retour_le: '2026-10-16' })
    expect(await screen.findByText('On attend : Réponse du client')).toBeInTheDocument()
    expect(screen.getByText(ARRET)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réponse reçue' }))
    expect(savApi.reprendreTicket).toHaveBeenCalledWith(CONTRAT.exemple.id)
    expect(await screen.findByRole('button', { name: 'Mettre en attente' })).toBeInTheDocument()
  }, 60000)

  it('attente fabricant : le délai continue', async () => {
    renderDetail({ ...OUVERT, attente_motif: 'fabricant', attente_retour_le: '2026-10-16' })
    expect(await screen.findByText('On attend : Fabricant')).toBeInTheDocument()
    expect(screen.getByText(DELAI_COURT)).toBeInTheDocument()
    expect(screen.queryByText(ARRET)).toBeNull()
    expect(screen.getByRole('button', { name: 'Réponse du fabricant reçue' })).toBeInTheDocument()
  }, 60000)

  it('un refus du serveur s\'affiche tel quel', async () => {
    const user = userEvent.setup()
    const message = 'La date « à revoir le » ne peut pas être dans le passé.'
    savApi.attenteClientTicket = vi.fn(() => Promise.reject(
      { response: { status: 400, data: { retour_le: [message] } } }))
    renderDetail(OUVERT)
    await user.click(await screen.findByRole('combobox', { name: 'On attend' }))
    await user.click(await screen.findByRole('option', { name: 'Retour à prévoir' }))
    fireEvent.change(screen.getByLabelText('Revoir le'), { target: { value: '2026-10-01' } })
    await user.click(screen.getByRole('button', { name: 'Mettre en attente' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
  }, 60000)
})

describe('TicketDetail — ASAV111 bandeau de garantie = verdict servi', () => {
  it('c : horloge du navigateur au 01/01/2028, verdict servi « oui » → « Garantie jusqu\'au », jamais expirée', async () => {
    vi.setSystemTime(new Date('2028-01-01T10:00:00'))
    renderDetail({ equipement_fin_garantie: '2026-04-02',
      equipement_fin_garantie_effective: '2027-02-10', sous_garantie_effectif: 'oui' })
    const [bandeau] = await screen.findAllByText(/Garantie jusqu'au 10\/02\/2027 \(légale\)/)
    // Le texte du bandeau est le verdict seul : aucun compte de jours.
    expect(bandeau.textContent).toBe('Garantie jusqu\'au 10/02/2027 (légale)')
    expect(screen.queryByText(/Garantie expirée/)).toBeNull()
  })

  it('d : verdict servi « non » → « Garantie expirée le », sans compte de jours', async () => {
    renderDetail({ equipement_fin_garantie: '2026-04-02',
      equipement_fin_garantie_effective: '2026-12-12', sous_garantie_effectif: 'non' })
    const [bandeau] = await screen.findAllByText(/Garantie expirée le 12\/12\/2026 \(légale\)/)
    expect(bandeau.textContent).toBe('Garantie expirée le 12/12/2026 (légale)')
    expect(screen.queryByText(/Garantie jusqu'au/)).toBeNull()
  })
})

describe('TicketDetail — D3 / XS-F9 « Garantie : qui paie ? »', () => {
  it('les trois lignes sous le chantier, sans contredire la mention du matériel', async () => {
    renderDetail({ equipement_fin_garantie: null,
      equipement_fin_garantie_effective: '2027-02-10', sous_garantie_effectif: 'oui' })
    const liste = await screen.findByRole('list', { name: 'Garantie : qui paie ?' })
    const lignes = within(liste).getAllByRole('listitem').map((li) => li.textContent)
    expect(lignes[0]).toMatch(/^Matériel.*Couvert.*Garantie de l’équipement, jusqu’au 14\/03\/2031/)
    expect(lignes[1]).toMatch(/^Main-d’œuvre.*À confirmer.*Garantie de pose/)
    expect(lignes[2]).toMatch(/^Déplacement.*Payant.*Contrat de maintenance, terminée le 05\/01\/2026/)
    expect(screen.getByText('jugé au 29 déc.')).toBeInTheDocument()
    // La mention sous le titre dit qu’elle ne parle que du matériel.
    expect(screen.getByText('Matériel :')).toBeInTheDocument()
  })
})
