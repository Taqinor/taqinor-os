import { describe, it, expect, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import api from '../../../api/axios'
import usePriseEnMain, { relirePriseEnMain, useRelireApresEnvoi } from './usePriseEnMain'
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

describe('Prise en main : relire après le geste (A4-05)', () => {
  const servir = async (config) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config })

  it('une écriture commerciale acceptée fait relire sans recharger la page', async () => {
    const lire = vi.fn(() => Promise.resolve(contrat.exemple))
    renderHook(() => useRelireApresEnvoi(true))
    renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(1))
    await act(() => api.get('/crm/leads/1/', { adapter: servir }))
    await act(() => api.post('/parametres/societe/', {}, { adapter: servir }))
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(lire).toHaveBeenCalledTimes(1)
    await act(() => api.post('/crm/leads/1/whatsapp-ouvert/', {}, { adapter: servir }))
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(2))
  })
})

// Tour 2 technicien, « à vérifier » : la carte et « ? Aide » disparus après la fermeture d'une feuille.
describe('Prise en main : une relecture ratée', () => {
  const lireUnePuis = (erreur) => vi.fn().mockResolvedValueOnce(contrat.exemple).mockRejectedValue(erreur)

  it.each([500, 429])('erreur %i : la carte et l’aide déjà affichées restent', async (status) => {
    const lire = lireUnePuis({ response: { status } })
    const { result } = renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(result.current).not.toBeNull())
    act(() => relirePriseEnMain())
    await waitFor(() => expect(lire).toHaveBeenCalledTimes(2))
    await act(() => new Promise((r) => setTimeout(r, 30)))
    expect(result.current).not.toBeNull()
  })

  it('accès retiré (403) : plus rien', async () => {
    const lire = lireUnePuis({ response: { status: 403 } })
    const { result } = renderHook(() => usePriseEnMain(lire))
    await waitFor(() => expect(result.current).not.toBeNull())
    act(() => relirePriseEnMain())
    await waitFor(() => expect(result.current).toBeNull())
  })
})
