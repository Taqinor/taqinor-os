import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* APX29 — « Ma tournée » sur la carte, composant PARTAGÉ par la planification
   et « Ma journée ». On vérifie : (1) les arrêts sont numérotés DANS L'ORDRE de
   la tournée ; (2) un arrêt sans GPS n'est jamais posé sur la carte (aucune
   position inventée) mais reste dans la liste ; (3) le bouton « Itinéraire »
   utilise le lien RENVOYÉ par l'endpoint (`itineraire_url`), jamais une URL
   reconstruite ; (4) la carte n'est pas montée du tout quand aucun arrêt n'a de
   coordonnées. */

// Seul le transport est remplacé : les écrans passent par le VRAI client `installationsApi`,
// et l'essai relève les adresses réellement demandées.
const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: http }))
vi.mock('../../components/MapView', () => ({ default: () => null }))

import MaJourneePage from '../../pages/interventions/MaJourneePage'
import PlanificationPage from '../../pages/installations/PlanificationPage'
import TourneeStops from './TourneeStops'
import { tourneeMarkers, tourneePath, stopLabel } from './TourneeStops.helpers'

const STOPS = [
  { id: 1, client_nom: 'Client A', site_ville: 'Casablanca', gps_lat: '33.57', gps_lng: '-7.58', itineraire_url: 'https://maps.example/1' },
  { id: 2, client_nom: 'Client B', site_ville: 'Rabat' }, // sans GPS
  { id: 3, installation_reference: 'CH-003', site_ville: 'Fès', gps_lat: '34.03', gps_lng: '-5.0' },
]

afterEach(() => { cleanup() })

describe('APX29 · marqueurs de tournée (logique pure)', () => {
  it('numérote les arrêts dans l’ordre de la tournée', () => {
    const markers = tourneeMarkers(STOPS)
    expect(markers.map((m) => m.badge)).toEqual([1, 3])
    expect(markers.map((m) => m.id)).toEqual([1, 3])
    expect(markers[0].label).toBe('1. Client A')
  })

  it('exclut de la carte les arrêts sans GPS (aucune position inventée)', () => {
    expect(tourneeMarkers(STOPS).some((m) => m.id === 2)).toBe(false)
    expect(tourneeMarkers([])).toEqual([])
    expect(tourneeMarkers(null)).toEqual([])
  })

  it('le tracé suit les arrêts géolocalisés, dans l’ordre', () => {
    expect(tourneePath(STOPS)).toEqual([[33.57, -7.58], [34.03, -5]])
  })

  it('le libellé retombe sur la référence puis sur l’id', () => {
    expect(stopLabel({ installation_reference: 'CH-009' }, 2)).toBe('2. CH-009')
    expect(stopLabel({ id: 42 }, 3)).toBe('3. #42')
  })
})

describe('APX29 · rendu', () => {
  it('liste les arrêts numérotés avec le lien Itinéraire de l’endpoint', () => {
    render(<TourneeStops stops={STOPS} />)
    const liste = screen.getByTestId('tournee-liste')
    expect(liste).toHaveTextContent('Client A')
    expect(liste).toHaveTextContent('Client B')
    expect(liste).toHaveTextContent('CH-003')
    // L'arrêt sans GPS reste listé, marqué honnêtement.
    expect(liste).toHaveTextContent('sans GPS')
    const lien = screen.getByRole('link', { name: /Itinéraire vers Client A/ })
    expect(lien).toHaveAttribute('href', 'https://maps.example/1')
  })

  it('aucun arrêt géolocalisé → message honnête, pas de carte vide', () => {
    render(<TourneeStops stops={[{ id: 9, client_nom: 'Sans GPS' }]} />)
    expect(screen.getByTestId('tournee-sans-gps')).toBeInTheDocument()
    expect(screen.getByTestId('tournee-liste')).toHaveTextContent('Sans GPS')
  })

  it('showList=false (Ma journée) : la carte seule, aucune liste dupliquée', () => {
    render(<TourneeStops stops={[{ id: 9, client_nom: 'Sans GPS' }]} showList={false} />)
    expect(screen.queryByTestId('tournee-liste')).toBeNull()
    expect(screen.getByTestId('tournee-stops')).toBeInTheDocument()
  })
})

describe('APX29 · la tournée vient d’un seul endpoint, celui qui existait', () => {
  const MA_TOURNEE = '/installations/interventions/ma-tournee/'
  const auth = { role: 'normal', permissions: ['installation_voir'] }
  const { data } = reponseContrat('installations', 'ma_tournee_journee')
  const adresses = () => http.get.mock.calls.map(([url]) => url)
  // Toute autre adresse qui servirait des arrêts ou des interventions en liste.
  const autresTournees = () => adresses().filter((u) => u !== MA_TOURNEE && /tournee|\/interventions\/(\?|$)/.test(u))

  beforeEach(() => {
    vi.clearAllMocks()
    http.get.mockImplementation((url) => (url === MA_TOURNEE
      ? Promise.resolve({ data: { ...data, stops: [{ ...data.stops[0], client_nom: 'Client de la tournée' }] } })
      : Promise.reject(new Error(`non servi : ${url}`))))
  })

  it('« Ma journée » : un appel, et l’arrêt affiché en vient', async () => {
    renderAvecAuth(<MaJourneePage />, auth, { theme: true })
    expect((await screen.findAllByText(/Client de la tournée/)).length).toBeGreaterThan(0)
    expect(adresses().filter((u) => u === MA_TOURNEE)).toHaveLength(1)
    expect(autresTournees()).toEqual([])
  })

  it('Planification, « Ma tournée » : un appel, et l’arrêt affiché en vient', async () => {
    renderAvecAuth(<PlanificationPage />, { role: 'responsable', permissions: ['installation_voir'] }, { theme: true })
    await userEvent.click(screen.getByText('Ma tournée'))
    await waitFor(() => expect(screen.getByTestId('tournee-liste')).toHaveTextContent('Client de la tournée'))
    expect(adresses().filter((u) => u === MA_TOURNEE)).toHaveLength(1)
    expect(adresses().filter((u) => /tournee/.test(u) && u !== MA_TOURNEE)).toEqual([])
  })

  it('le composant partagé n’appelle rien : il reçoit les arrêts', () => {
    render(<TourneeStops stops={STOPS} />)
    for (const verbe of Object.values(http)) expect(verbe).not.toHaveBeenCalled()
  })
})
