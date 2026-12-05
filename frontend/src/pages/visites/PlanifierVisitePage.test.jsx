import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, waitFor, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/* T4-X8-017 — « Assigner à » ne propose que les comptes qui peuvent OUVRIR une
   visite : la liste vient du sélecteur de collègues filtré côté serveur sur
   `visites_voir` (`apps/crm/collegues.py::filtrer_par_permission`, le prédicat
   du viewset des visites), plus de l'annuaire `/users/` entier. */

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../api/axios', () => ({
  default: { get: (...a) => get(...a), post: (...a) => post(...a) },
}))

import PlanifierVisitePage from './PlanifierVisitePage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('PlanifierVisitePage — T4-X8-017', () => {
  it('lit les assignables filtrés sur visites_voir, jamais /users/', async () => {
    get.mockResolvedValue({ data: [{ id: 7, username: 'tech', first_name: 'Karim' }] })
    render(<MemoryRouter><PlanifierVisitePage /></MemoryRouter>)
    await waitFor(() => expect(get).toHaveBeenCalled())
    const [url, config] = get.mock.calls[0]
    expect(url).toBe('/crm/assignable-users/')
    expect(config.params).toEqual({ permission: 'visites_voir' })
    expect(get.mock.calls.map((c) => c[0])).not.toContain('/users/')
  })
})

/* AVIS28 — créneau (date + heure + durée pré-remplie par type de visite) et
   avertissement de conflits renvoyé SANS bloquer la planification. */
describe('PlanifierVisitePage — AVIS28 (créneau et conflits)', () => {
  const rendre = () => render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<PlanifierVisitePage />} />
        <Route path="/visites/:id" element={<p>Fiche visite ouverte</p>} />
      </Routes>
    </MemoryRouter>,
  )

  const choisirClient = async () => {
    get.mockImplementation((url) => Promise.resolve({
      data: url.includes('leads-recherche')
        ? { results: [{ id: 9, nom: 'Client Zed', ville: 'Rabat', telephone: '0600' }] }
        : [],
    }))
    rendre()
    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'Zed' } })
    fireEvent.click(await screen.findByText('Client Zed'))
  }

  it('pré-remplit la durée selon le type de visite (60 / 90 / 120), modifiable', async () => {
    get.mockResolvedValue({ data: [] })
    rendre()
    const duree = screen.getByLabelText('Durée (minutes)')
    expect(duree).toHaveValue(60) // AVIS333 : pré-remplie dès le montage (type par défaut)
    const type = screen.getByLabelText('Type de visite')
    fireEvent.change(type, { target: { value: 'ci' } })
    expect(duree).toHaveValue(120)
    fireEvent.change(type, { target: { value: 'point_eau' } })
    expect(duree).toHaveValue(90)
    fireEvent.change(type, { target: { value: 'toiture' } })
    expect(duree).toHaveValue(60)
    fireEvent.change(duree, { target: { value: '45' } })
    fireEvent.change(type, { target: { value: 'ci' } })
    expect(duree).toHaveValue(45) // la saisie de l'utilisateur n'est jamais écrasée
  })

  it('envoie date, heure et durée au serveur', async () => {
    post.mockResolvedValue({ data: { id: 55 } })
    await choisirClient()
    fireEvent.change(screen.getByLabelText('Date prévue'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Heure de début'), { target: { value: '09:30' } })
    fireEvent.change(screen.getByLabelText('Type de visite'), { target: { value: 'ci' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/visites/visites/', {
      lead: 9, date_prevue: '2026-12-10', heure_debut: '09:30', duree_minutes: 120,
    }))
    expect(await screen.findByText('Fiche visite ouverte')).toBeInTheDocument()
  })

  it('AVIS333 : libellé « Technicien », types nommés, colonne bornée, bouton à la taille de son libellé', async () => {
    get.mockResolvedValue({ data: [] })
    rendre()
    expect(document.querySelector('label[for="visite-commercial"]')).toHaveTextContent('Technicien')
    expect(screen.queryByText('Assigner à')).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Résidentiel · toiture' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Agricole · pompage' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Commercial · site professionnel' })).toBeInTheDocument()
    expect(screen.getByTestId('planifier-colonne').className).toContain('max-w-[640px]')
    expect(screen.getByRole('button', { name: 'Planifier la visite' }).className).not.toContain('w-full')
  })

  it('sans durée saisie, la durée par défaut du type par défaut est envoyée', async () => {
    post.mockResolvedValue({ data: { id: 55 } })
    await choisirClient()
    fireEvent.change(screen.getByLabelText('Heure de début'), { target: { value: '08:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(post).toHaveBeenCalled())
    expect(post.mock.calls[0][1]).toHaveProperty('duree_minutes', 60)
  })

  it('affiche les conflits renvoyés en texte, la visite est créée et s’ouvre sur demande', async () => {
    post.mockResolvedValue({
      data: {
        id: 55,
        conflits: [{ id: 3, debut: '2026-12-10T09:00:00+01:00', fin: '2026-12-10T10:00:00+01:00', lead_nom: 'Client Yan' }],
      },
    })
    await choisirClient()
    fireEvent.change(screen.getByLabelText('Date prévue'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Heure de début'), { target: { value: '09:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    const avertissement = await screen.findByTestId('visite-conflits')
    expect(avertissement).toHaveTextContent('Client Yan')
    expect(avertissement).toHaveTextContent('09:00–10:00')
    expect(screen.queryByText('Fiche visite ouverte')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la visite' }))
    expect(await screen.findByText('Fiche visite ouverte')).toBeInTheDocument()
  })
})
