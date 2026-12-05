import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
// AVIS70 — les données du test SONT le contrat committé (PACT10) : aucun
// mock inventé à la main.
import TABLEAU from '../../../../backend/django_core/apps/visites/contract_samples/tableau_de_bord.json'
import LISTE from '../../../../backend/django_core/apps/visites/contract_samples/tableau_de_bord_liste.json'

const { getTableauDeBord, getTableauDeBordListe } = vi.hoisted(() => ({
  getTableauDeBord: vi.fn(), getTableauDeBordListe: vi.fn(),
}))
vi.mock('../../api/visitesApi', () => ({
  default: {
    getTableauDeBord: (...a) => getTableauDeBord(...a),
    getTableauDeBordListe: (...a) => getTableauDeBordListe(...a),
  },
}))

import TableauDeBordVisitesPage from './TableauDeBordVisitesPage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const afficher = () => {
  getTableauDeBord.mockResolvedValue({ data: TABLEAU.exemple })
  getTableauDeBordListe.mockResolvedValue({ data: LISTE.exemple })
  render(<MemoryRouter><TableauDeBordVisitesPage /></MemoryRouter>)
}

describe('TableauDeBordVisitesPage — AVIS70', () => {
  it('affiche les délais (médiane, 80e centile) et dit l’absence de mesure en texte', async () => {
    afficher()
    expect(await screen.findByText('Lead → visite planifiée')).toBeInTheDocument()
    expect(screen.getByText('2,5 j')).toBeInTheDocument()
    expect(screen.getByText('6,1 j')).toBeInTheDocument()
    expect(screen.getByText('Pas encore de mesure sur la période.')).toBeInTheDocument()
    expect(screen.getByText('86 %')).toBeInTheDocument()
    expect(getTableauDeBord.mock.calls[0][0]).toEqual({ periode: '30' })
  })

  it('un chiffre cliqué ouvre la liste filtrée, statut écrit en texte', async () => {
    afficher()
    fireEvent.click(await screen.findByRole('button', {
      name: 'Voir la liste : Terminées, en attente de revue (3)',
    }))
    await waitFor(() => expect(getTableauDeBordListe).toHaveBeenCalled())
    expect(getTableauDeBordListe.mock.calls[0][0]).toEqual({
      indicateur: 'en_attente_revue', periode: '30',
    })
    expect(await screen.findByText('Karim Bennani')).toBeInTheDocument()
    expect(screen.getByText('Terminée')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Karim Bennani/ })).toHaveAttribute('href', '/visites/7')
  })

  it('les cellules par technicien filtrent sur le technicien (« aucun » sans assigné)', async () => {
    afficher()
    fireEvent.click(await screen.findByRole('button', {
      name: 'Voir la liste : Visites annulées, Sans technicien (1)',
    }))
    await waitFor(() => expect(getTableauDeBordListe).toHaveBeenCalled())
    expect(getTableauDeBordListe.mock.calls[0][0]).toEqual({
      indicateur: 'annulees', periode: '30', technicien: 'aucun',
    })
  })

  it('changer de période relit le serveur', async () => {
    afficher()
    await screen.findByText('Lead → visite planifiée')
    fireEvent.click(screen.getByRole('radio', { name: '90 jours' }))
    await waitFor(() => expect(getTableauDeBord).toHaveBeenCalledWith({ periode: '90' }, expect.anything()))
  })
})
