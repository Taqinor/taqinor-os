import { createElement, lazy, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// Tour 4 (T4-J1) — sans réseau, un écran jamais ouvert dit « Hors ligne » ; l'application reste ouverte.
const { sonde } = vi.hoisted(() => ({ sonde: vi.fn() }))
vi.mock('../lib/sondeReseau', async (vrai) => ({ ...(await vrai()), sondeReseau: sonde }))
vi.mock('../lib/monitoring', () => ({ captureException: () => Promise.resolve(null) }))

import RouteErrorBoundary from './RouteErrorBoundary'
import EcranHorsLigne from './EcranHorsLigne'
import PageErreurChargement from './PageErreurChargement'
import { installerRechargementChunk } from '../lib/journalProblemes'

const reseau = vi.spyOn(window.navigator, 'onLine', 'get')
const ecranAbsent = () => lazy(() => Promise.reject(
  new TypeError('Failed to fetch dynamically imported module: https://x/assets/MaterielChantiers.js')))
const ouvrir = (ecran) => render(
  <RouteErrorBoundary><Suspense fallback="…">{createElement(ecran)}</Suspense></RouteErrorBoundary>)

describe('écran demandé sans réseau', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    reseau.mockReturnValue(false)
    sonde.mockResolvedValue(false)
  })
  afterEach(cleanup)

  it('le code de l’écran manque hors ligne : aucun rechargement de la page', () => {
    const cible = new EventTarget()
    const recharger = vi.fn()
    installerRechargementChunk({ cible, recharger, stockage: { getItem: () => null, setItem: () => {} } })
    cible.dispatchEvent(new Event('vite:preloadError'))
    expect(recharger).not.toHaveBeenCalled()
    reseau.mockReturnValue(true)
    cible.dispatchEvent(new Event('vite:preloadError'))
    expect(recharger).toHaveBeenCalledTimes(1)
  })

  it('« Hors ligne » et deux gestes, jamais « Une erreur est survenue »', async () => {
    ouvrir(ecranAbsent())
    expect(await screen.findByRole('heading', { name: 'Hors ligne' })).toBeInTheDocument()
    expect(screen.queryByText('Une erreur est survenue')).not.toBeInTheDocument()
    for (const nom of ['Revenir', 'Réessayer']) expect(screen.getByRole('button', { name: nom })).toHaveClass('min-h-11')
  })

  it('un échec né hors ligne reste « Hors ligne » quand on revient sur l’écran', async () => {
    const Ecran = ecranAbsent()
    ouvrir(Ecran)
    await screen.findByRole('heading', { name: 'Hors ligne' })
    cleanup()
    reseau.mockReturnValue(true)
    ouvrir(Ecran)
    expect(await screen.findByRole('heading', { name: 'Hors ligne' })).toBeInTheDocument()
  })

  it('en ligne, un code introuvable reste une erreur', async () => {
    reseau.mockReturnValue(true)
    ouvrir(ecranAbsent())
    expect(await screen.findByText('Une erreur est survenue')).toBeInTheDocument()
  })

  it('ne recharge que si le réseau répond', async () => {
    const recharger = vi.fn()
    render(<EcranHorsLigne recharger={recharger} />)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Toujours pas de réseau.')).toBeInTheDocument()
    expect(recharger).not.toHaveBeenCalled()
    sonde.mockResolvedValue(true)
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(recharger).toHaveBeenCalledTimes(1))
  })

  it.each([
    ['timeout of 20000ms exceeded', /./], ['Request failed with status code 502', /^Erreur serveur/], ['La liste est réservée au bureau.', /^La liste est réservée au bureau\.$/],
  ])('liste lente ou en panne, réseau présent : « %s » se dit en français', (error, attendu) => {
    reseau.mockReturnValue(true)
    const { container } = render(<PageErreurChargement title="Impossible de charger" error={error} onRetry={vi.fn()} />)
    expect(container).not.toHaveTextContent(/timeout|exceeded|Request failed/)
    expect(container.textContent.replace('Impossible de charger', '').replace('Réessayer', '')).toMatch(attendu)
  })

  it('liste déjà ouverte puis relue sans réseau : dite « Hors ligne », relue au retour', () => {
    const relire = vi.fn()
    render(<PageErreurChargement title="Impossible de charger" error="Network Error" onRetry={relire} />)
    expect(screen.getByText(/^Hors ligne : cette liste se charge avec le réseau/)).toBeInTheDocument()
    expect(screen.queryByText('Network Error')).not.toBeInTheDocument()
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(relire).toHaveBeenCalledTimes(1)
  })
})
