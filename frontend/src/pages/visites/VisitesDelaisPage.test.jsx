import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* AVIS45 — page « Délais des visites ». Les données de test sont l'EXEMPLE du
   contrat serveur (`delais.json`, AVIS300), jamais une forme écrite à la main. */
import DELAIS from '../../../../backend/django_core/apps/visites/contract_samples/delais.json'

const { getDelaisVisites } = vi.hoisted(() => ({ getDelaisVisites: vi.fn() }))
vi.mock('../../api/visitesApi', () => ({
  default: { getDelaisVisites: (...a) => getDelaisVisites(...a) },
}))

import VisitesDelaisPage from './VisitesDelaisPage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const rendre = () => render(<MemoryRouter><VisitesDelaisPage /></MemoryRouter>)

describe('VisitesDelaisPage — AVIS45', () => {
  it('affiche les étapes, les groupes et les retards avec leur type en texte et leur lien', async () => {
    getDelaisVisites.mockResolvedValue({ data: DELAIS.exemple })
    rendre()
    expect((await screen.findAllByText('Visite planifiée → réalisée')).length).toBeGreaterThan(0)
    expect(getDelaisVisites.mock.calls[0][0]).toEqual({ jours: 30 })
    expect(screen.getByText('Par technicien')).toBeInTheDocument()
    expect(screen.getByText('Par commercial')).toBeInTheDocument()
    // Le type de retard est écrit en toutes lettres.
    expect(screen.getByText(/Visite terminée, non validée · depuis 5 j/)).toBeInTheDocument()
    expect(screen.getByText(/Lead sans visite planifiée · depuis 8 j/)).toBeInTheDocument()
    // Chaque ligne mène à la visite ou au lead.
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('/visites/7')
    expect(hrefs).toContain('/crm/leads/44')
    // Étape sans mesure : tiret, jamais « null ».
    expect(screen.queryByText(/null/)).not.toBeInTheDocument()
  })

  it('changer de période relit l’API avec la période choisie', async () => {
    getDelaisVisites.mockResolvedValue({ data: DELAIS.exemple })
    rendre()
    await screen.findAllByText('Visite planifiée → réalisée')
    fireEvent.click(screen.getByRole('radio', { name: '90 jours' }))
    await waitFor(() => expect(getDelaisVisites).toHaveBeenCalledTimes(2))
    expect(getDelaisVisites.mock.calls[1][0]).toEqual({ jours: 90 })
  })

  it('AVIS45 (T2) — les boutons de période sont des cibles de 48 px (sur cette page seulement)', async () => {
    getDelaisVisites.mockResolvedValue({ data: DELAIS.exemple })
    rendre()
    await screen.findAllByText('Visite planifiée → réalisée')
    // jsdom ne mesure rien : la hauteur est portée par la classe des enfants
    // directs du groupe (`*:min-h-12` = 3 rem = 48 px), passée au Segmented.
    expect(screen.getByRole('radiogroup').className).toMatch(/(^|\s)\*:min-h-12(\s|$)/)
    expect(screen.getAllByRole('radio')).toHaveLength(3)
  })

  it('aucun retard : état vide dit en français', async () => {
    getDelaisVisites.mockResolvedValue({
      data: { ...DELAIS.exemple, en_retard: [], en_retard_total: 0 },
    })
    rendre()
    expect(await screen.findByText('Aucun dossier en retard')).toBeInTheDocument()
  })

  it('erreur serveur : message en français', async () => {
    getDelaisVisites.mockRejectedValue({ response: { status: 403, data: { detail: 'Réservé au responsable des visites.' } } })
    rendre()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
