import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

beforeAll(polyfillResizeObserver)

function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider>{ui}</ThemeProvider></MemoryRouter>)
}

/* NTOBS5 — écran self-service « Sauvegardes » : lecture seule des BackupRun
   déjà produits (YOPSB1/2). Alerte visuelle si le drill est périmé (>30j). */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getMesSauvegardes: vi.fn(),
  },
}))

import parametresApi from '../../api/parametresApi'
import SauvegardesPage from './SauvegardesPage'
import { polyfillResizeObserver } from '../../test/selectNatif'

describe('SauvegardesPage (NTOBS5)', () => {
  it('affiche la dernière sauvegarde et un drill récent sans alerte de péremption', async () => {
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: {
        derniere_sauvegarde: { date: hier, statut: 'termine' },
        dernier_drill: { date: hier, statut: 'termine' },
        rpo_planifie: 'quotidien, 03:00',
        rto_annonce_heures: 24,
      },
    })
    renderPage(<SauvegardesPage />)
    await waitFor(() => expect(screen.getByText(/Réussie le/)).toBeInTheDocument())
    expect(screen.getByText(/quotidien, 03:00/)).toBeInTheDocument()
    expect(screen.queryByText(/Périmé/)).not.toBeInTheDocument()
  })

  it('affiche une alerte rouge si le drill est périmé (>30j sans succès)', async () => {
    const ancien = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString()
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: {
        derniere_sauvegarde: { date: ancien, statut: 'termine' },
        dernier_drill: { date: ancien, statut: 'termine' },
        rpo_planifie: 'quotidien, 03:00',
        rto_annonce_heures: null,
      },
    })
    renderPage(<SauvegardesPage />)
    await waitFor(() => expect(screen.getByText(/Périmé/)).toBeInTheDocument())
  })

  it('badge danger quand le dernier test a échoué hier (ADCG42)', async () => {
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: {
        derniere_sauvegarde: { date: hier, statut: 'termine' },
        dernier_drill: { date: hier, statut: 'echec' },
        rpo_planifie: null,
        rto_annonce_heures: null,
      },
    })
    renderPage(<SauvegardesPage />)
    await waitFor(() =>
      expect(screen.getByText(/Dernier test de restauration en échec le/)).toBeInTheDocument())
    expect(screen.queryByText(/Périmé/)).not.toBeInTheDocument()
  })

  it('copie non configurée puis en échec (ADCG31)', async () => {
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const base = {
      derniere_sauvegarde: { date: hier, statut: 'termine' },
      dernier_drill: { date: hier, statut: 'termine' },
      rpo_planifie: null,
      rto_annonce_heures: null,
    }
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: { ...base, copie_distante: { etat: 'off', date: hier } },
    })
    const { unmount } = renderPage(<SauvegardesPage />)
    await waitFor(() =>
      expect(screen.getByText('Copie hors serveur : non configurée')).toBeInTheDocument())
    unmount()
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: { ...base, copie_distante: { etat: 'echec', date: hier, message: 'injoignable' } },
    })
    renderPage(<SauvegardesPage />)
    await waitFor(() =>
      expect(screen.getByText(/Copie hors serveur en échec le/)).toBeInTheDocument())
  })

  it('échec de la copie : la cause est affichée (ADCG115)', async () => {
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const base = {
      derniere_sauvegarde: { date: hier, statut: 'termine' },
      dernier_drill: { date: hier, statut: 'termine' },
      rpo_planifie: null,
      rto_annonce_heures: null,
    }
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: { ...base, copie_distante: { etat: 'echec', date: hier, message: 'injoignable' } },
    })
    const { unmount } = renderPage(<SauvegardesPage />)
    await waitFor(() =>
      expect(screen.getByText(/^Copie hors serveur en échec le .+ : injoignable$/)).toBeInTheDocument())
    unmount()
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: { ...base, copie_distante: { etat: 'echec', date: hier, message: '' } },
    })
    renderPage(<SauvegardesPage />)
    const badge = await screen.findByText(/Copie hors serveur en échec le/)
    expect(badge.textContent).not.toContain(' : ') // l'heure de la date garde son « : »
  })

  it("affiche un état vide propre quand aucune sauvegarde n'existe encore", async () => {
    parametresApi.getMesSauvegardes.mockResolvedValueOnce({
      data: {
        derniere_sauvegarde: null,
        dernier_drill: null,
        rpo_planifie: null,
        rto_annonce_heures: null,
      },
    })
    renderPage(<SauvegardesPage />)
    await waitFor(() =>
      expect(screen.getByText(/Aucune sauvegarde réussie/)).toBeInTheDocument())
    expect(screen.getByText(/Aucun test de restauration/)).toBeInTheDocument()
  })
})

describe('SauvegardesPage — lecture en échec', () => {
  it('dit l’échec sans liste vide, puis « Réessayer » relit', async () => {
    parametresApi.getMesSauvegardes.mockReset()
    parametresApi.getMesSauvegardes.mockRejectedValueOnce(new Error('boom'))
    parametresApi.getMesSauvegardes.mockResolvedValue({ data: {} })
    renderPage(<SauvegardesPage />)
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.getByRole('alert')).toHaveTextContent('Chargement impossible.')
    expect(screen.queryByText(/Aucune sauvegarde/)).not.toBeInTheDocument()
    fireEvent.click(bouton)
    expect(await screen.findByText(/Aucune sauvegarde/)).toBeInTheDocument()
  })
})
