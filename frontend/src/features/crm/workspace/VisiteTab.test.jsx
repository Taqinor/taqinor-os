// AVIS13 / AVIS11 — onglet « Visite » de la fiche lead : historique des visites
// du lead (la plus récente d'abord, forme résumé) + carte riche de la plus
// récente (créneau, technicien, complétude, photos, liens, « Ouvrir la visite »).
// Formes lues : visite_resume.json / visite_terrain.json (lane L0).
import {
  describe, it, expect, vi, afterEach, beforeEach,
} from 'vitest'
import {
  render, screen, cleanup, waitFor, fireEvent,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const navigate = vi.fn()
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig()),
  useNavigate: () => navigate,
}))
vi.mock('../../../api/visitesApi', () => ({
  default: {
    getVisitesResume: vi.fn(), getVisite: vi.fn(), createVisite: vi.fn(), constaterVisite: vi.fn(),
  },
}))
vi.mock('../../../ui/confirm', () => ({ toast: { error: vi.fn() } }))
vi.mock('../../../api/crmApi', () => ({ default: { getLeadVisites: vi.fn() } }))

// AVIS54 — le dialogue est remplacé par un témoin qui expose ses props.
vi.mock('../relances/MessageVisiteDialog', () => ({
  default: ({ open, visiteId, type, leadId }) => (open
    ? <div data-testid="dialogue-message" data-visite={visiteId} data-type={type} data-lead={leadId} /> : null),
}))

import visitesApi from '../../../api/visitesApi'
import VisiteTab from './VisiteTab'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import crmApi from '../../../api/crmApi'

const ligne = (o) => ({
  id: 1, statut: 'brouillon', statut_libelle: 'Planifiée', gabarit: 'toiture',
  date_prevue: '2026-12-01', heure_debut: null, duree_minutes: null,
  technicien: null, completude_pourcent: 0, photos_count: 0, validee_le: null,
  url: '/visites/1', ...o,
})

const AGREGAT = {
  id: 3, statut: 'en_cours', gabarit: 'toiture',
  date_prevue: '2026-12-10', heure_debut: '09:30', duree_minutes: 60,
  fin_prevue: '2026-12-10T10:30:00+01:00',
  commercial: { id: 4, nom: 'Karim' },
  liens: {
    lead: { id: 118, nom: 'Alami' },
    client: null,
    chantier: { id: 12, reference: 'CHT-202612-0001' },
    devis: [{ id: 40, reference: 'DEV-202612-0007', statut: 'envoye' }],
  },
  completude: { complet: false, pourcent: 70, faits: 7, total: 10, manquants: [] },
}

const monter = () => render(<MemoryRouter><VisiteTab leadId={118} /></MemoryRouter>)

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AVIS13 — historique des visites du lead', () => {
  it('lit les visites du lead en forme résumé, la plus récente d’abord', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({
      data: [
        ligne({ id: 1, date_prevue: '2026-11-01', statut_libelle: 'Validée' }),
        ligne({ id: 3, date_prevue: '2026-12-10', heure_debut: '09:30', duree_minutes: 60, technicien: { id: 4, nom: 'Karim' } }),
        ligne({ id: 2, date_prevue: '2026-11-20' }),
      ],
    })
    visitesApi.getVisite.mockResolvedValue({ data: AGREGAT })
    monter()
    await waitFor(() => expect(visitesApi.getVisitesResume).toHaveBeenCalled())
    expect(visitesApi.getVisitesResume.mock.calls[0][0]).toMatchObject({ lead: 118 })
    const dates = await screen.findAllByTestId('visite-ligne-date')
    expect(dates).toHaveLength(3)
    expect(dates[0].textContent).toContain('09:30 · 60 min')
    expect(dates[0].textContent).toContain('Karim')
  })

  // Fiche d'exemple : le « résumé » du module Visites l'écarte, l'onglet lit les visites de la fiche.
  const visitesDeLaFiche = () => exempleContrat('crm', 'lead_visites')
  const monterExemple = (props) => render(<MemoryRouter><VisiteTab leadId={118} exemple {...props} /></MemoryRouter>)

  it('A3-07 — fiche d’exemple : « Ouvrir la visite » porte le repère « terminer la visite »', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: visitesDeLaFiche() })
    visitesApi.getVisite.mockResolvedValue({ data: AGREGAT })
    monterExemple()
    const bouton = await screen.findByRole('button', { name: 'Ouvrir la visite' })
    expect(crmApi.getLeadVisites).toHaveBeenCalledWith(118)
    expect(visitesApi.getVisitesResume).not.toHaveBeenCalled()
    expect(bouton).toHaveAttribute('data-aide', 'geste-terminer-visite')
    expect(document.querySelectorAll('[data-aide="geste-terminer-visite"]')).toHaveLength(1)
    fireEvent.click(bouton)
    expect(navigate).toHaveBeenCalledWith('/visites/3')
  })

  it('fiche d’exemple, détail de la visite illisible : sa ligne porte le repère', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: visitesDeLaFiche() })
    visitesApi.getVisite.mockRejectedValue(new Error('boom'))
    monterExemple()
    await waitFor(() => expect(document.querySelector('[data-aide="geste-terminer-visite"]')).not.toBeNull())
    fireEvent.click(document.querySelector('[data-aide="geste-terminer-visite"]'))
    expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/^\/visites\/(9|12)$/))
  })

  it('Z22 — fiche d’exemple sans visite : « Planifier une visite » porte le repère et mène à la date de la fiche', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { ...visitesDeLaFiche(), visites: [] } })
    render(<MemoryRouter><input type="date" aria-label="date de la fiche" data-aide="geste-planifier-visite" />
      <VisiteTab leadId={118} exemple /></MemoryRouter>)
    const bouton = await screen.findByRole('button', { name: 'Planifier une visite' })
    expect(bouton).toHaveAttribute('data-aide', 'geste-terminer-visite')
    fireEvent.click(bouton)
    await waitFor(() => expect(screen.getByLabelText('date de la fiche')).toHaveFocus())
    // La création directe est refusée sur l'exemple.
    expect(visitesApi.createVisite).not.toHaveBeenCalled()
  })

  it('Z34 — fiche d’exemple sans visite : l’onglet dit de commencer par la date', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { ...visitesDeLaFiche(), visites: [] } })
    monterExemple()
    expect(await screen.findByRole('note')).toHaveTextContent(
      'Commencez par la date : « Planifier une visite » vous y mène. Choisissez aujourd’hui, puis « Visite faite » paraît ici.')
  })

  it('Z22 — la date posée sur la fiche relit les visites de l’onglet', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { ...visitesDeLaFiche(), visites: [] } })
    const { rerender } = monterExemple({ datePrevue: null })
    await waitFor(() => expect(crmApi.getLeadVisites).toHaveBeenCalledTimes(1))
    rerender(<MemoryRouter><VisiteTab leadId={118} exemple datePrevue="2026-12-31" /></MemoryRouter>)
    await waitFor(() => expect(crmApi.getLeadVisites).toHaveBeenCalledTimes(2))
  })

  it('sans visite : message vide', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [] })
    monter()
    expect(await screen.findByText(/Aucune visite technique planifiée/)).toBeInTheDocument()
  })
})

describe('AVIS11 — carte visite riche', () => {
  it('montre statut texte, créneau, technicien, complétude, photos, liens et « Ouvrir la visite »', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({
      data: [ligne({ id: 3, date_prevue: '2026-12-10', statut: 'en_cours', statut_libelle: 'En cours', photos_count: 2 })],
    })
    visitesApi.getVisite.mockResolvedValue({ data: AGREGAT })
    monter()
    const carte = await screen.findByTestId('visite-carte-riche')
    expect(visitesApi.getVisite).toHaveBeenCalledWith(3)
    expect(carte.textContent).toContain('En cours')
    expect(carte.textContent).toContain('09:30')
    expect(carte.textContent).toContain('10:30')
    expect(carte.textContent).toContain('Karim')
    expect(carte.textContent).toContain('70 %')
    expect(carte.textContent).toContain('2 photos')
    expect(carte.textContent).toContain('DEV-202612-0007')
    expect(carte.textContent).toContain('CHT-202612-0001')
    const bouton = screen.getByRole('button', { name: 'Ouvrir la visite' })
    expect(bouton.className).toMatch(/min-h-12/)
    fireEvent.click(bouton)
    expect(navigate).toHaveBeenCalledWith('/visites/3')
  })

  it('un agrégat sans créneau ni liens n’affiche ni « undefined » ni ligne vide', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [ligne({ id: 3 })] })
    visitesApi.getVisite.mockResolvedValue({
      data: { id: 3, statut: 'brouillon', date_prevue: null },
    })
    monter()
    const carte = await screen.findByTestId('visite-carte-riche')
    expect(carte.textContent).not.toContain('undefined')
    expect(carte.textContent).not.toContain('null')
  })
})

describe('AVIS54 — messages client de la visite', () => {
  it('quatre boutons ≥ 48 px ; un clic monte le dialogue avec visiteId et type', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [ligne({ id: 3, statut: 'en_cours' })] })
    visitesApi.getVisite.mockResolvedValue({ data: AGREGAT })
    monter()
    await screen.findByTestId('visite-carte-riche')
    const types = {
      'Confirmation': 'confirmation', 'Rappel la veille': 'rappel_veille',
      'En route': 'en_route', 'Compte rendu': 'compte_rendu',
    }
    for (const [nom, type] of Object.entries(types)) {
      const b = screen.getByRole('button', { name: nom })
      expect(b.className).toMatch(/min-h-12/)
      fireEvent.click(b)
      const d = await screen.findByTestId('dialogue-message')
      expect(d.dataset.visite).toBe('3')
      expect(d.dataset.type).toBe(type)
      expect(d.dataset.lead).toBe('118')
    }
  })
})

/* CADV134 — « Visite faite » sur la carte visite du lead : la boîte dit la suite
   AVANT le geste, puis `terminer {constat: true}` (CADV133) et l'encadré
   « Devis final » (CADV124). Horloge figée au 12/12/2026 (Date seule). */
describe('CADV134 — Visite faite en un geste', () => {
  const PROPOSE = exempleContrat('visites', 'visite_terrain', 'exemple_devis_final_propose')
  const avecVisite = (date_prevue, statut = 'brouillon') => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [ligne({ id: 3, statut, date_prevue })] })
    visitesApi.getVisite.mockResolvedValue({ data: { ...AGREGAT, statut, date_prevue } })
  }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0))
    window.confirm = vi.fn(() => true)
  })
  afterEach(() => { vi.useRealTimers() })

  it('visite d’avant-hier : la boîte annonce le débrief, puis constat et « Devis final » proposé', async () => {
    avecVisite('2026-12-10')
    visitesApi.constaterVisite.mockResolvedValue({
      data: { ...AGREGAT, statut: 'terminee', devis_final_propose: PROPOSE },
    })
    monter()
    const bouton = await screen.findByRole('button', { name: /^Visite faite/ })
    expect(bouton.className).toMatch(/min-h-12/)
    expect(bouton.className).toMatch(/w-full/)
    fireEvent.click(bouton)
    expect(await screen.findByText('Visite notée faite.')).toBeInTheDocument()
    expect(window.confirm.mock.calls[0][0]).toContain('« Débrief visite » sera posé pour demain')
    expect(visitesApi.constaterVisite).toHaveBeenCalledWith(3)
    expect(screen.getByTestId('devis-final-propose')).toHaveTextContent(PROPOSE.reference)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('visite ancienne : la boîte dit qu’aucune relance ne sera posée', async () => {
    avecVisite('2026-12-01', 'en_cours')
    visitesApi.constaterVisite.mockResolvedValue({ data: { ...AGREGAT, statut: 'terminee', devis_final_propose: null } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /^Visite faite/ }))
    expect(await screen.findByText('Visite notée faite.')).toBeInTheDocument()
    expect(window.confirm.mock.calls[0][0]).toContain('Aucune relance : visite ancienne')
    expect(screen.queryByTestId('devis-final-propose')).not.toBeInTheDocument()
  })

  it('Z34 — fiche d’exemple : la boîte dit « répétition », rien n’est annoncé, la fiche se relit', async () => {
    crmApi.getLeadVisites.mockResolvedValue({ data: { visites: [ligne({ id: 3, statut: 'brouillon', date_prevue: '2026-12-12' })] } })
    visitesApi.getVisite.mockResolvedValue({ data: { ...AGREGAT, statut: 'brouillon', date_prevue: '2026-12-12', exemple: true } })
    visitesApi.constaterVisite.mockResolvedValue({ data: { ...AGREGAT, statut: 'terminee', exemple: true } })
    const onConstat = vi.fn()
    render(<MemoryRouter><VisiteTab leadId={118} exemple onConstat={onConstat} /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /^Visite faite/ }))
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining(
      'Répétition : la visite d’exemple sera notée faite. Rien n’est réellement posé.'))
    expect(window.confirm).not.toHaveBeenCalledWith(expect.stringContaining('Débrief'))
    await waitFor(() => expect(onConstat).toHaveBeenCalledTimes(1))
  })

  it('annuler la boîte n’envoie rien', async () => {
    avecVisite('2026-12-12')
    window.confirm = vi.fn(() => false)
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /^Visite faite/ }))
    await waitFor(() => expect(window.confirm).toHaveBeenCalled())
    expect(visitesApi.constaterVisite).not.toHaveBeenCalled()
  })

  it('une visite future ou déjà terminée n’a pas de bouton', async () => {
    avecVisite('2026-12-13')
    monter()
    await screen.findByTestId('visite-carte-riche')
    expect(screen.queryByRole('button', { name: /^Visite faite/ })).not.toBeInTheDocument()
    cleanup()
    avecVisite('2026-12-01', 'terminee')
    monter()
    await screen.findByTestId('visite-carte-riche')
    expect(screen.queryByRole('button', { name: /^Visite faite/ })).not.toBeInTheDocument()
  })

  it('R2-09/R2-11 — le bouton est DANS la carte, qui passe à « terminée » sans recharger', async () => {
    avecVisite('2026-12-12')
    visitesApi.constaterVisite.mockResolvedValue({
      data: { ...AGREGAT, statut: 'terminee', devis_final_propose: PROPOSE },
    })
    monter()
    const carte = await screen.findByTestId('visite-carte-riche')
    const bouton = screen.getByRole('button', { name: /^Visite faite/ })
    expect(carte).toContainElement(bouton)
    fireEvent.click(bouton)
    expect(await screen.findByText('Visite notée faite.')).toBeInTheDocument()
    expect(carte).toContainElement(screen.getByTestId('devis-final-propose'))
    expect(carte).toHaveTextContent('Terminée — à revoir')
    expect(carte).not.toHaveTextContent('Planifiée')
    expect(visitesApi.getVisitesResume).toHaveBeenCalledTimes(1)
    // T2-02 (b) — l'encadré de la visite notée faite ici n'est jamais doublé.
    expect(screen.getAllByTestId('devis-final-propose')).toHaveLength(1)
  })

  it('T2-02 (b) — visite déjà faite, devis pas encore final : « Devis final » offert sur l’onglet à qui peut cocher', async () => {
    visitesApi.getVisitesResume.mockResolvedValue({ data: [ligne({ id: 3, statut: 'terminee', date_prevue: '2026-12-11' })] })
    visitesApi.getVisite.mockResolvedValue({
      data: { ...AGREGAT, statut: 'terminee', date_prevue: '2026-12-11', devis_final_propose: PROPOSE },
    })
    monter()
    const carte = await screen.findByTestId('visite-carte-riche')
    expect(carte).toContainElement(screen.getByTestId('devis-final-propose'))
    expect(screen.getAllByTestId('devis-final-propose')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Marquer « Devis final »' })).toBeInTheDocument()
    for (const propose of [{ ...PROPOSE, peut_cocher: false }, { ...PROPOSE, deja_final: true }]) {
      cleanup()
      visitesApi.getVisite.mockResolvedValue({
        data: { ...AGREGAT, statut: 'terminee', date_prevue: '2026-12-11', devis_final_propose: propose },
      })
      monter()
      await screen.findByTestId('visite-carte-riche')
      expect(screen.queryByTestId('devis-final-propose')).not.toBeInTheDocument()
    }
  })

  it('R2-02/R2-03 — sans droit de cocher : pas de bouton « Devis final », une phrase qui dit qui coche', async () => {
    avecVisite('2026-12-12')
    visitesApi.constaterVisite.mockResolvedValue({
      data: { ...AGREGAT, statut: 'terminee', devis_final_propose: { ...PROPOSE, peut_cocher: false } },
    })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /^Visite faite/ }))
    expect(await screen.findByText(
      'Visite notée faite. Le devis final reste à cocher par le responsable du dossier.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Devis final/ })).not.toBeInTheDocument()
  })

  it('un 409 affiche son detail sous le bouton', async () => {
    avecVisite('2026-12-11')
    const detail = 'Cette visite est prévue le 13/12/2026 : elle ne peut pas être dite faite avant cette date.'
    visitesApi.constaterVisite.mockRejectedValue({ response: { status: 409, data: { detail } } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: /^Visite faite/ }))
    expect(await screen.findByTestId('visite-faite-erreur')).toHaveTextContent(detail)
  })
})
