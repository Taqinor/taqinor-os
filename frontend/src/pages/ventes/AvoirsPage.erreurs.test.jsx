import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

/* AFAC61 — un échec de chargement des avoirs affiche une ERREUR, plus jamais
   « Aucun avoir — Créez-en un ». */

const droits = vi.hoisted(() => ({ directeur: false }))
vi.mock('../../hooks/useHasPermission', () => ({ useEstDirecteur: () => droits.directeur, useIsAdmin: () => true, useHasPermission: () => true }))
vi.mock('../../api/ventesApi', () => ({
  default: {
    getAvoirs: vi.fn(),
    annulerAvoir: vi.fn(),
    deleteAvoir: vi.fn(),
    telechargerAvoirPdf: vi.fn(),
  },
}))

import ventesApi from '../../api/ventesApi'
import AvoirsPage from './AvoirsPage'

afterEach(() => { cleanup(); vi.clearAllMocks(); droits.directeur = false })

describe('AvoirsPage — AFAC61 : erreurs affichées', () => {
  it('chargement en échec : erreur serveur affichée, pas « Aucun avoir »', async () => {
    ventesApi.getAvoirs.mockRejectedValue({
      response: { status: 503, data: { detail: 'Service momentanément indisponible.' } },
    })
    render(<MemoryRouter><AvoirsPage /></MemoryRouter>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Service momentanément indisponible.')
    expect(screen.queryByText('Aucun avoir')).toBeNull()
  })

  it('annulation refusée : la raison du serveur s\'affiche', async () => {
    ventesApi.getAvoirs.mockResolvedValue({
      data: { count: 1, next: null, results: [{ id: 4, reference: 'AV-004', statut: 'emise', total_ttc: '100.00' }] },
    })
    ventesApi.annulerAvoir.mockRejectedValue({
      response: { status: 400, data: { detail: 'Annulation refusée : avoir déjà imputé.' } },
    })
    render(<MemoryRouter><AvoirsPage /></MemoryRouter>)
    await screen.findByText('AV-004')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await user.click(await screen.findByRole('button', { name: "Annuler l'avoir" }))
    expect(await screen.findByText('Annulation refusée : avoir déjà imputé.')).toBeInTheDocument()
  })
})

describe('AvoirsPage — passe-outre du directeur : « Supprimer »', () => {
  const UN_AVOIR = { data: { count: 1, next: null, results: [{ id: 5, reference: 'AV-005', statut: 'emise', total_ttc: '120.00' }] } }

  it('absent pour un compte qui n’est pas Directeur', async () => {
    ventesApi.getAvoirs.mockResolvedValue(UN_AVOIR)
    render(<MemoryRouter><AvoirsPage /></MemoryRouter>)
    await screen.findByText('AV-005')
    expect(screen.queryByRole('button', { name: 'Supprimer' })).toBeNull()
  })

  const ouvrir = async (rejet) => {
    droits.directeur = true
    ventesApi.getAvoirs.mockResolvedValue(UN_AVOIR)
    ventesApi.deleteAvoir.mockRejectedValue({ response: { status: 409, data: rejet }, config: {} })
    render(<MemoryRouter><AvoirsPage /></MemoryRouter>)
    await screen.findByText('AV-005')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(ventesApi.deleteAvoir).toHaveBeenCalledWith(5)
  }

  it('« Annuler » dans le dialogue commun : aucune erreur affichée', async () => {
    await ouvrir({ detail: 'Un avoir ne se supprime pas : annulez-le.', passe_outre: 'directeur' })
    await new Promise((r) => { setTimeout(r, 20) })  // laisse le `catch` de l'écran s'exécuter
    expect(screen.queryByText(/ne se supprime pas/)).toBeNull()
  })

  it('refus non franchissable : la phrase du serveur s’affiche', async () => {
    await ouvrir({ detail: "Un avoir ne se supprime pas : annulez-le. Passe-outre impossible : L'avance née de cet avoir a été utilisée." })
    expect(await screen.findByText(/Passe-outre impossible/)).toBeInTheDocument()
  })
})
