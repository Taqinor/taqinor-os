import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* AERR115 — la liste des visites n'affiche que la réponse de la DERNIÈRE
   demande : « Mes visites » lent + bascule immédiate vers « Toutes » rapide. */

const { getVisites, getVisitesResume, updateVisite, constaterVisite } = vi.hoisted(() => ({
  getVisites: vi.fn(), getVisitesResume: vi.fn(), updateVisite: vi.fn(), constaterVisite: vi.fn(),
}))
vi.mock('../../api/visitesApi', () => ({
  default: {
    getVisites: (...a) => getVisites(...a),
    getVisitesResume: (...a) => getVisitesResume(...a),
    updateVisite: (...a) => updateVisite(...a),
    constaterVisite: (...a) => constaterVisite(...a),
  },
}))

const { valideur } = vi.hoisted(() => ({ valideur: { current: false } }))
vi.mock('../../hooks/useHasPermission', () => ({
  useHasPermission: () => valideur.current,
}))

import VisitesListPage from './VisitesListPage'

afterEach(() => { cleanup(); vi.clearAllMocks(); valideur.current = false })

const visite = (id, nom) => ({
  id, lead_nom: nom, statut: 'en_cours', complet: false, manquants_count: 1,
})

describe('VisitesListPage — AERR115', () => {
  it('réponses dans le désordre : la dernière demande gagne', async () => {
    let resoudreMine
    getVisites
      .mockImplementationOnce(() => new Promise((r) => { resoudreMine = r }))
      .mockResolvedValueOnce({ data: { results: [visite(2, 'Visite Toutes')] } })
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    await waitFor(() => expect(getVisites).toHaveBeenCalledTimes(1))
    expect(getVisites.mock.calls[0][0]).toMatchObject({ mine: 1 })

    fireEvent.click(screen.getByRole('radio', { name: 'Toutes' }))
    expect(await screen.findByText('Visite Toutes')).toBeInTheDocument()

    // La réponse lente de « Mes visites » arrive APRÈS : ignorée.
    await act(async () => { resoudreMine({ data: { results: [visite(1, 'Visite Mine')] } }) })
    expect(screen.getByText('Visite Toutes')).toBeInTheDocument()
    expect(screen.queryByText('Visite Mine')).not.toBeInTheDocument()
  })
})

describe('VisitesListPage — AVIS331 (correction T3 : un seul mot pour « planifiée »)', () => {
  it('une visite au statut brouillon se lit « Prévue » (liste et filtre), jamais « Brouillon »', async () => {
    getVisites.mockResolvedValue({ data: { results: [{ ...visite(5, 'Client Planifié'), statut: 'brouillon' }] } })
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    await screen.findByText('Client Planifié')
    expect(screen.getAllByText('Prévue').length).toBeGreaterThan(0)
    expect(screen.queryByText('Brouillon')).not.toBeInTheDocument()
  })
})

describe('VisitesListPage — R2-09/R2-10 (« Visite faite » dans sa carte)', () => {
  it('le bouton est dans la carte de SA visite, la pastille passe à « terminée » sans recharger', async () => {
    const p = (n) => String(n).padStart(2, '0')
    const d = new Date()
    const aujourdhui = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    getVisites.mockResolvedValue({ data: { results: [
      { ...visite(8, 'Client Huit'), statut: 'brouillon', date_prevue: aujourdhui },
      { ...visite(9, 'Client Neuf'), statut: 'brouillon', date_prevue: '2099-01-01' },
    ] } })
    constaterVisite.mockResolvedValue({ data: { id: 8, statut: 'terminee', devis_final_propose: null } })
    window.confirm = vi.fn(() => true)
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    const carte = (await screen.findByText('Client Huit')).closest('li')
    const bouton = within(carte).getByRole('button', { name: /^Visite faite/ })
    expect(carte.className).toMatch(/border/)
    expect(within(screen.getByText('Client Neuf').closest('li')).queryByRole('button', { name: /^Visite faite/ }))
      .not.toBeInTheDocument()
    fireEvent.click(bouton)
    expect(await within(carte).findByText('Visite notée faite.')).toBeInTheDocument()
    expect(within(carte).queryByText('Prévue')).not.toBeInTheDocument()
    expect(getVisites).toHaveBeenCalledTimes(1)
  })
})

/* AVIS27 — planning d'équipe : vue semaine × technicien, conflits en texte,
   filtres, replanifier par glisser ET par le bouton « Déplacer » (WCAG 2.5.7). */
describe('VisitesListPage — AVIS27 (planning semaine)', () => {
  const creneauRow = (id, tech, date, heure, extra = {}) => ({
    id, statut: 'brouillon', gabarit: 'toiture', date_prevue: date, heure_debut: heure, duree_minutes: 60,
    technicien: tech, lead_nom: `Client ${id}`, ...extra,
  })
  const KARIM = { id: 5, nom: 'Karim' }
  const SARA = { id: 6, nom: 'Sara' }
  const LIGNES = [
    creneauRow(1, KARIM, '2026-12-08', '09:00'),
    creneauRow(2, KARIM, '2026-12-08', '09:30'),
    creneauRow(3, SARA, '2026-12-09', '14:00', { statut: 'en_cours', gabarit: 'ci', duree_minutes: 120 }),
  ]

  const ouvrirSemaine = async () => {
    getVisites.mockResolvedValue({ data: { results: [] } })
    getVisitesResume.mockImplementation(() => Promise.resolve({
      data: { count: LIGNES.length, next: null, previous: null, results: LIGNES },
    }))
    updateVisite.mockResolvedValue({ data: {} })
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('radio', { name: 'Semaine' }))
    fireEvent.change(await screen.findByLabelText('Semaine du'), { target: { value: '2026-12-07' } })
    return screen.findByTestId('creneau-1')
  }

  it('AVIS331 (correction T3) — la légende du planning dit la date en français, jamais l’ISO', async () => {
    await ouvrirSemaine()
    const legende = document.querySelector('caption')
    expect(legende).toHaveTextContent('Planning de la semaine du 7 décembre 2026, par technicien')
    expect(legende.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })

  it('place les créneaux par technicien et par jour, avec heure de fin', async () => {
    const c1 = await ouvrirSemaine()
    expect(c1).toHaveTextContent('09:00–10:00')
    expect(within(screen.getByTestId('cellule-5-2026-12-08')).getByTestId('creneau-2')).toBeInTheDocument()
    expect(within(screen.getByTestId('cellule-6-2026-12-09')).getByTestId('creneau-3')).toHaveTextContent('14:00–16:00')
    expect(getVisitesResume).toHaveBeenCalled()
  })

  it('signale un conflit en TEXTE sur les deux créneaux qui se chevauchent, pas sur les autres', async () => {
    await ouvrirSemaine()
    expect(screen.getByTestId('conflit-1')).toHaveTextContent('Conflit : chevauche Client 2')
    expect(screen.getByTestId('conflit-2')).toHaveTextContent('Conflit : chevauche Client 1')
    expect(screen.queryByTestId('conflit-3')).not.toBeInTheDocument()
  })

  it('le filtre technicien réduit la grille', async () => {
    await ouvrirSemaine()
    fireEvent.change(screen.getByLabelText('Technicien'), { target: { value: '6' } })
    expect(screen.queryByTestId('creneau-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('creneau-3')).toBeInTheDocument()
  })

  it('les filtres statut et gabarit réduisent la grille', async () => {
    await ouvrirSemaine()
    fireEvent.change(screen.getByLabelText('Gabarit'), { target: { value: 'ci' } })
    expect(screen.queryByTestId('creneau-1')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Gabarit'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Statut'), { target: { value: 'en_cours' } })
    expect(screen.queryByTestId('creneau-2')).not.toBeInTheDocument()
    expect(screen.getByTestId('creneau-3')).toBeInTheDocument()
  })

  it('« Déplacer » (sans glisser) appelle la planification avec date et heure', async () => {
    await ouvrirSemaine()
    fireEvent.click(screen.getByRole('button', { name: 'Déplacer la visite Client 3' }))
    fireEvent.change(await screen.findByLabelText('Nouvelle date'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Nouvelle heure de début'), { target: { value: '10:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer le déplacement' }))
    await waitFor(() => expect(updateVisite).toHaveBeenCalledWith(3, { date_prevue: '2026-12-10', heure_debut: '10:30' }))
  })

  it('glisser une visite sur un autre jour appelle la même écriture', async () => {
    await ouvrirSemaine()
    fireEvent.drop(screen.getByTestId('cellule-6-2026-12-10'), { dataTransfer: { getData: () => '3' } })
    await waitFor(() => expect(updateVisite).toHaveBeenCalledWith(3, { date_prevue: '2026-12-10' }))
  })
})

/* AVIS331 — « Toutes les visites » : portée d'équipe par défaut pour un valideur,
   ligne datée/créneau/technicien, annulées repliées, recherche. */
describe('VisitesListPage — AVIS331 (liste d’équipe)', () => {
  const ligne = (id, nom, extra = {}) => ({
    id, lead_nom: nom, ville: 'Mohammedia', statut: 'brouillon', complet: false, manquants_count: 3,
    date_prevue: '2026-12-12', heure_debut: '15:00', duree_minutes: 60,
    technicien: { id: 9, nom: 'Youssef Technicien' }, completude_pourcent: 40,
    points_faits: 2, points_total: 5, ...extra,
  })
  const ouvrir = async (rows) => {
    getVisites.mockResolvedValue({ data: { results: rows } })
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    await waitFor(() => expect(getVisites).toHaveBeenCalled())
  }

  it('un valideur atterrit sur « Toutes » (sans mine=1), un technicien sur « Mes visites »', async () => {
    valideur.current = true
    await ouvrir([ligne(1, 'Fatima Tazi')])
    expect(getVisites.mock.calls[0][0]).not.toHaveProperty('mine')
    cleanup(); vi.clearAllMocks(); valideur.current = false
    await ouvrir([ligne(1, 'Fatima Tazi')])
    expect(getVisites.mock.calls[0][0]).toMatchObject({ mine: 1 })
  })

  it('la ligne dit date française, créneau et technicien ; plus de « prévue le » ISO', async () => {
    await ouvrir([ligne(1, 'Fatima Tazi'), ligne(2, 'Sans Heure', { heure_debut: null })])
    expect(await screen.findByText(/samedi 12 décembre · 15:00–16:00 · Youssef Technicien/)).toBeInTheDocument()
    expect(screen.getByText(/sans heure · Youssef Technicien/)).toBeInTheDocument()
    expect(screen.queryByText(/prévue le/)).not.toBeInTheDocument()
    expect(screen.getByText('Planning et liste des visites de l’équipe')).toBeInTheDocument()
  })

  it('les annulées sont repliées sous « Annulées (N) », sans « manquant(s) »', async () => {
    await ouvrir([ligne(1, 'Fatima Tazi'), ligne(2, 'Karim Annule', { statut: 'annulee' })])
    expect(await screen.findByText('Fatima Tazi')).toBeInTheDocument()
    expect(screen.queryByText('Karim Annule')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annulées (1)' }))
    const carte = screen.getByText('Karim Annule').closest('[role="button"]')
    expect(carte).not.toHaveTextContent('manquant')
  })

  it('AVIS331 (T2) — la complétude se lit « N/M points » (nombres servis par la liste)', async () => {
    await ouvrir([ligne(1, 'Fatima Tazi'), ligne(2, 'Complete', { complet: true, points_faits: 5, manquants_count: 0 })])
    const carte = (await screen.findByText('Fatima Tazi')).closest('[role="button"]')
    expect(carte).toHaveTextContent('2/5 points')
    expect(carte).not.toHaveTextContent('manquant')
    expect(screen.getByText('Complete').closest('[role="button"]')).toHaveTextContent('Complète')
  })

  it('la recherche filtre les lignes chargées (client, ville)', async () => {
    await ouvrir([ligne(1, 'Fatima Tazi'), ligne(2, 'Karim Bennani', { ville: 'Bouskoura' })])
    await screen.findByText('Fatima Tazi')
    fireEvent.change(screen.getByLabelText('Rechercher (client, ville)'), { target: { value: 'tazi' } })
    expect(screen.getByText('Fatima Tazi')).toBeInTheDocument()
    expect(screen.queryByText('Karim Bennani')).not.toBeInTheDocument()
  })
})

/* AVIS332 — cartes du planning : client + ville, statut en pastille, jour courant. */
describe('VisitesListPage — AVIS332 (cartes du planning)', () => {
  it('la carte dit client et ville, le statut a une icône, la colonne du jour est marquée', async () => {
    const aujourdhui = new Date()
    const iso = `${aujourdhui.getFullYear()}-${String(aujourdhui.getMonth() + 1).padStart(2, '0')}-${String(aujourdhui.getDate()).padStart(2, '0')}`
    getVisites.mockResolvedValue({ data: { results: [] } })
    getVisitesResume.mockResolvedValue({ data: { results: [{
      id: 60, statut: 'en_cours', gabarit: 'toiture', date_prevue: iso, heure_debut: '09:00',
      duree_minutes: 60, technicien: { id: 5, nom: 'Karim' }, lead_nom: 'Fatima Tazi', ville: 'Mohammedia',
    }] } })
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('radio', { name: 'Semaine' }))
    const carte = await screen.findByTestId('creneau-60')
    expect(carte).toHaveTextContent('09:00–10:00 · Fatima Tazi · Mohammedia')
    expect(carte).not.toHaveTextContent('Visite #60')
    // Fusion AVIS50 : l'icône vient du composant partagé StatutVisite, la teinte de la pastille.
    expect(within(carte).getByTestId('statut-pastille-en_cours').querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(within(carte).getByText('En cours')).toBeInTheDocument()
    expect(document.querySelector('[aria-current="date"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Déplacer la visite Fatima Tazi' })).toBeInTheDocument()
  })
})

/* AVIS50 (K7) — la liste : lignes ≥ 56 px, statut et complétude en texte avec
   icône, date lisible ; commandes ≥ 48 px. */
describe('VisitesListPage — AVIS50 (liste lisible)', () => {
  it('ligne ≥ 56 px, statut + complétude en texte avec icône, date lisible', async () => {
    getVisites.mockResolvedValue({
      data: { results: [{ ...visite(4, 'Client Liste'), ville: 'Rabat', date_prevue: '2026-09-14' }] },
    })
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    const ligne = (await screen.findByText('Client Liste')).closest('[role="button"]')
    expect(ligne.className).toContain('min-h-14')
    expect(ligne).toHaveTextContent('En cours')
    expect(ligne).toHaveTextContent('1 manquant(s)')
    // Fusion AVIS331 : date française longue, créneau et technicien (au lieu de « prévue Lundi 14/09 »).
    expect(ligne).toHaveTextContent('lundi 14 septembre · sans heure · Non assigné')
    expect(ligne).not.toHaveTextContent('2026-09-14')
    const statut = Array.from(ligne.querySelectorAll('span')).find((el) => el.textContent === 'En cours')
    expect(statut.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByRole('radio', { name: 'Mes visites' }).parentElement.className).toContain('[&>button]:min-h-12')
  })

  it('erreur de chargement : texte + icône', async () => {
    getVisites.mockRejectedValue(new Error('boom'))
    render(<MemoryRouter><VisitesListPage /></MemoryRouter>)
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Chargement des visites impossible.')
    expect(alerte.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  })
})
