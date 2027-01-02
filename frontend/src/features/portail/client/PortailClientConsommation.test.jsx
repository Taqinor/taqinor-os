import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

/* ADOC140 — « Ma consommation » : série, alertes ouvertes, choix du site, et
   message « non raccordé » (contrat ma_consommation.json). */

vi.mock('../../../api/portailApi', () => ({
  default: { consommation: vi.fn(), chantiers: { liste: vi.fn() } },
}))

import portailApi from '../../../api/portailApi'
import PortailClientConsommation from './PortailClientConsommation.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPage() {
  portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
  return render(
    <MemoryRouter><ThemeProvider><PortailClientConsommation /></ThemeProvider></MemoryRouter>,
  )
}

describe('PortailClientConsommation — ADOC140', () => {
  it('affiche la série servie et « 1 alerte ouverte », puis relit avec ?chantier=', async () => {
    portailApi.consommation.mockResolvedValue(reponseContrat('portail', 'ma_consommation'))
    renderPage()
    const { points } = exempleContrat('portail', 'ma_consommation')
    // F6 — nombres écrits à la française.
    await screen.findByText('42,5')
    expect(screen.getByText('39,8')).toBeTruthy()
    expect(screen.queryByText(points[0].energy_kwh)).toBeNull()
    expect(screen.getByText(/produit moins que prévu/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Prévenez le service après-vente' }))
      .toHaveAttribute('href', '/portail/client/sav')
    expect(screen.getByTestId('consommation-alertes').textContent).toBe('1 alerte ouverte')
    expect(portailApi.consommation).toHaveBeenLastCalledWith({})

    await screen.findByRole('option', { name: 'CH-2026-0012' })
    fireEvent.change(screen.getByLabelText('Site'), { target: { value: '12' } })
    await waitFor(() => expect(portailApi.consommation).toHaveBeenLastCalledWith({ chantier: '12' }))
  })

  it('provider_configure:false affiche « Suivi de production non raccordé »', async () => {
    portailApi.consommation.mockResolvedValue(
      reponseContrat('portail', 'ma_consommation', 'exemple_sans_provider'))
    renderPage()
    expect(await screen.findByText('Suivi de production non raccordé')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Prévenez le service après-vente' })).toBeNull()
    expect(screen.getByTestId('consommation-alertes').textContent).toBe('Aucune alerte ouverte')
  })

  it('relevés servis sans fournisseur : tableau affiché (AMON6)', async () => {
    portailApi.consommation.mockResolvedValue({ data: {
      window_days: 90,
      points: [
        { date: '2026-08-01', energy_kwh: '410.0' },
        { date: '2026-09-01', energy_kwh: '395.5' },
        { date: '2026-10-01', energy_kwh: '402.2' },
      ],
      provider_configure: false,
      alertes_ouvertes: 0,
    } })
    renderPage()
    expect(await screen.findByText('Production des 90 derniers jours')).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(screen.queryByText('Suivi de production non raccordé')).toBeNull()
  })

  it('AMON83 — chaque relevé affiche sa période (mensuel ≠ journée)', async () => {
    portailApi.consommation.mockResolvedValue({ data: {
      window_days: 90,
      points: [
        { date: '2026-09-01', period_days: 30, energy_kwh: '450.00' },
        { date: '2026-10-01', period_days: 1, energy_kwh: '15.00' },
      ],
      provider_configure: false,
      alertes_ouvertes: 0,
    } })
    renderPage()
    expect(await screen.findByText('Période (j)')).toBeTruthy()
    expect(screen.getByText('30 j')).toBeTruthy()
    expect(screen.getByText('1 j')).toBeTruthy()
  })
})
