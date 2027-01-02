// Famille « un réglage, un enregistrement » (Chantiers et stock) : les quatre
// règles d'un formulaire des Paramètres, sur la section Supervision.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

vi.mock('../../api/monitoringApi', () => ({ default: { getSettings: vi.fn(), saveSettings: vi.fn() } }))
vi.mock('../../features/parametres/useCanModifierParametres', () => ({ useCanModifierParametres: () => true }))

import monitoringApi from '../../api/monitoringApi'
import MonitoringSection from './MonitoringSection'

const sert = (pct, auto = false) => monitoringApi.getSettings.mockResolvedValue(
  { data: { underperf_threshold_pct: pct, auto_create_ticket: auto } })
const seuil = () => screen.findByLabelText('Seuil de sous-performance (%)')
const bouton = () => screen.queryByRole('button', { name: /Enregistrer/ })
const taper = async (v) => fireEvent.change(await seuil(), { target: { value: v } })

describe('Supervision : les règles communes d’un formulaire de réglage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sert('20.00')
    monitoringApi.saveSettings.mockImplementation(c => Promise.resolve({ data: c }))
    render(<ConfirmProvider><MonitoringSection /></ConfirmProvider>)
  })
  afterEach(cleanup)

  it('« Enregistrer » paraît au premier changement, part au retour ; seul le champ changé est envoyé', async () => {
    await seuil()
    expect(bouton()).toBeNull()
    await taper('35')
    expect(screen.getByTestId('resume-changements')).toHaveTextContent('Seuil de sous-performance (%) : de 20.00 à 35')
    await taper('20')
    expect(bouton()).toBeNull()
    await taper('35')
    fireEvent.click(bouton())
    await waitFor(() => expect(monitoringApi.saveSettings).toHaveBeenCalledWith({ underperf_threshold_pct: '35' }))
  })

  it('quitter la page avec une saisie demande confirmation', async () => {
    await taper('35')
    const depart = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(depart)
    expect(depart.defaultPrevented).toBe(true)
  })

  it('un refus se lit sous son champ et s’efface quand on le corrige', async () => {
    monitoringApi.saveSettings.mockRejectedValue(
      { response: { status: 400, data: { underperf_threshold_pct: ['Le seuil va de 0 à 100.'] } } })
    await taper('900')
    fireEvent.click(bouton())
    expect(await screen.findByTestId('erreur-underperf_threshold_pct')).toHaveTextContent('Le seuil va de 0 à 100.')
    expect(await seuil()).toHaveValue(900)
    expect(await seuil()).toHaveAttribute('aria-invalid', 'true')
    await taper('90')
    expect(screen.queryByTestId('erreur-underperf_threshold_pct')).toBeNull()
  })

  it.each([['Garder ma version', 1], ['Ne pas enregistrer', 0]])(
    'un collègue a changé le même champ : « %s »', async (choix, ecritures) => {
      await taper('35')
      sert('50.00')
      fireEvent.click(bouton())
      expect(await screen.findByText(/Seuil de sous-performance \(%\) « 50.00 »/)).toBeInTheDocument()
      expect(monitoringApi.saveSettings).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: choix }))
      await waitFor(() => expect(screen.queryByText('Quelqu’un a modifié ce réglage entre-temps')).toBeNull())
      expect(monitoringApi.saveSettings).toHaveBeenCalledTimes(ecritures)
      expect(await seuil()).toHaveValue(35)
    })
})
