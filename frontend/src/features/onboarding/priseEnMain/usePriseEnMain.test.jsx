import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import usePriseEnMain from './usePriseEnMain'
import { signalerOuverture } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  signalerOuverture: vi.fn(() => Promise.resolve()),
}))

describe('Prise en main : une coche se voit partout', () => {
  it('le geste coché par l’écran fait relire aussi la carte et l’aide posées ailleurs', async () => {
    const cle = contrat.exemple.paliers[0].gestes.find((g) => g.etat === 'a_faire').cle
    const lireAide = vi.fn(() => Promise.resolve(contrat.exemple))
    const lireCarte = vi.fn(() => Promise.resolve(contrat.exemple))
    renderHook(() => usePriseEnMain(lireAide))
    await waitFor(() => expect(lireAide).toHaveBeenCalledTimes(1))
    renderHook(() => usePriseEnMain(lireCarte, cle))
    await waitFor(() => expect(signalerOuverture).toHaveBeenCalledWith(cle))
    await waitFor(() => expect(lireAide).toHaveBeenCalledTimes(2))
    expect(lireCarte).toHaveBeenCalledTimes(2)
  })
})
