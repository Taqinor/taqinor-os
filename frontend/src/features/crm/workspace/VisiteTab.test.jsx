// AVIS13 / AVIS11 — onglet « Visite » de la fiche lead : historique des visites
// du lead (la plus récente d'abord, forme résumé) + carte riche de la plus
// récente (créneau, technicien, complétude, photos, liens, « Ouvrir la visite »).
// Formes lues : visite_resume.json / visite_terrain.json (lane L0).
import {
  describe, it, expect, vi, afterEach,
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
  default: { getVisites: vi.fn(), getVisite: vi.fn(), createVisite: vi.fn() },
}))
vi.mock('../../../ui/confirm', () => ({ toast: { error: vi.fn() } }))

import visitesApi from '../../../api/visitesApi'
import VisiteTab, { trierVisitesRecentesDabord } from './VisiteTab'

const ligne = (o) => ({
  id: 1, statut: 'brouillon', statut_libelle: 'Planifiée', gabarit: 'toiture',
  date_prevue: '2026-12-01', heure_debut: null, duree_minutes: null,
  technicien: null, completude_pourcent: 0, photos_count: 0, validee_le: null,
  url: '/visites/1', ...o,
})

const AGREGAT = {
  id: 3, statut: 'en_cours', statut_libelle: 'En cours', gabarit: 'toiture',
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
  photos: [{ id: 1 }, { id: 2 }],
}

const monter = () => render(<MemoryRouter><VisiteTab leadId={118} /></MemoryRouter>)

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AVIS13 — historique des visites du lead', () => {
  it('lit les visites du lead en forme résumé, la plus récente d’abord', async () => {
    visitesApi.getVisites.mockResolvedValue({
      data: [
        ligne({ id: 1, date_prevue: '2026-11-01', statut_libelle: 'Validée' }),
        ligne({ id: 3, date_prevue: '2026-12-10', heure_debut: '09:30', duree_minutes: 60, technicien: { id: 4, nom: 'Karim' } }),
        ligne({ id: 2, date_prevue: '2026-11-20' }),
      ],
    })
    visitesApi.getVisite.mockResolvedValue({ data: AGREGAT })
    monter()
    await waitFor(() => expect(visitesApi.getVisites).toHaveBeenCalled())
    expect(visitesApi.getVisites.mock.calls[0][0]).toMatchObject({ lead: 118, forme: 'resume' })
    const dates = await screen.findAllByTestId('visite-ligne-date')
    expect(dates).toHaveLength(3)
    expect(dates[0].textContent).toContain('09:30 · 60 min')
    expect(dates[0].textContent).toContain('Karim')
  })

  it('tri : date décroissante puis id décroissant, sans date en dernier', () => {
    const t = trierVisitesRecentesDabord([
      { id: 1, date_prevue: '2026-11-01' }, { id: 2, date_prevue: null },
      { id: 4, date_prevue: '2026-12-01' }, { id: 3, date_prevue: '2026-12-01' },
    ])
    expect(t.map((v) => v.id)).toEqual([4, 3, 1, 2])
  })

  it('sans visite : message vide', async () => {
    visitesApi.getVisites.mockResolvedValue({ data: [] })
    monter()
    expect(await screen.findByText(/Aucune visite technique planifiée/)).toBeInTheDocument()
  })
})

describe('AVIS11 — carte visite riche', () => {
  it('montre statut texte, créneau, technicien, complétude, photos, liens et « Ouvrir la visite »', async () => {
    visitesApi.getVisites.mockResolvedValue({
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
    visitesApi.getVisites.mockResolvedValue({ data: [ligne({ id: 3 })] })
    visitesApi.getVisite.mockResolvedValue({
      data: { id: 3, statut: 'brouillon', statut_libelle: 'Planifiée', date_prevue: null },
    })
    monter()
    const carte = await screen.findByTestId('visite-carte-riche')
    expect(carte.textContent).not.toContain('undefined')
    expect(carte.textContent).not.toContain('null')
  })
})
