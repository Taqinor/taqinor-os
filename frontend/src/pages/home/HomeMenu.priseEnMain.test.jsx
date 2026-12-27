// C-03 : au téléphone, la commerciale arrive sur « Mes applications » ; sa prise
// en main doit y être (maquette `TelCommercial`), et nulle part ailleurs rien.
import { isMobileMock } from '../../test/mobileMocks'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import { lirePriseEnMain } from '../../features/onboarding/priseEnMain/priseEnMainApi'
import HomeMenu from './HomeMenu'

vi.mock('../../router/moduleRoutes', () => ({ moduleConfigs: [], moduleNavSections: [] }))
vi.mock('../../api/reportingApi', () => ({ default: { kpiBadges: () => Promise.resolve({ data: { badges: [] } }) } }))
vi.mock('../../api/visitesApi', () => ({ default: { getMaJournee: () => Promise.resolve({ data: {} }) } }))
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: { lead: 9, nom: 'Exemple' } })),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

function monter({ modulesDesactives = [] } = {}) {
  const store = configureStore({
    reducer: { auth: (s = { role: 'normal', permissions: [], modulesDesactives, user: { id: 7 } }) => s },
  })
  return render(<Provider store={store}><MemoryRouter><HomeMenu /></MemoryRouter></Provider>)
}
const carte = () => screen.queryByRole('complementary', { name: 'Ma prise en main' })
const passer = () => new Promise((r) => { setTimeout(r, 20) })

describe('HomeMenu — la prise en main au téléphone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isMobileMock.mockReturnValue(true)
    lirePriseEnMain.mockResolvedValue(contrat.exemple)
  })

  it('la commerciale accordée y voit ses paliers, sa fiche d’exemple, son référent et sa file', async () => {
    monter()
    const aside = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    expect(aside.getAttribute('data-variante')).toBe('paliers')
    // Sur « Mes applications », rien d'autre ne nomme ce bloc : il porte son titre.
    expect(screen.getByRole('heading', { name: 'Ma prise en main' })).toBeInTheDocument()
    expect(aside.textContent).toContain('Cette semaine')
    expect((await screen.findByRole('link', { name: /Ma fiche d’exemple/ })).getAttribute('href')).toBe('/crm/leads/9')
    expect(aside.textContent).toContain('Demander à Salma')
    // FB-02 — le doré vise le geste que la carte montre (ici un geste de la file), pas la file en général.
    expect(screen.getByRole('link', { name: 'Le faire maintenant' }).getAttribute('href')).toBe('/crm/relances')
  })

  it('au bureau : rien, aucun appel', async () => {
    isMobileMock.mockReturnValue(false)
    monter()
    await passer()
    expect(carte()).toBeNull()
    expect(lirePriseEnMain).not.toHaveBeenCalled()
  })

  it('fonction éteinte : rien, aucun appel', async () => {
    monter({ modulesDesactives: ['prise_en_main'] })
    await passer()
    expect(carte()).toBeNull()
    expect(lirePriseEnMain).not.toHaveBeenCalled()
  })

  it('sans accord : rien', async () => {
    lirePriseEnMain.mockResolvedValue(contrat.exemple_non_accorde)
    monter()
    await waitFor(() => expect(lirePriseEnMain).toHaveBeenCalled())
    await passer()
    expect(carte()).toBeNull()
    expect(screen.queryByRole('link', { name: /Ouvrir ma file du jour|Le faire maintenant/ })).toBeNull()
  })

  it('le Technicien a son propre écran : pas de carte ici', async () => {
    lirePriseEnMain.mockResolvedValue({
      ...contrat.exemple,
      paliers: [{ ...contrat.exemple.paliers[0], gestes: [{ ...contrat.exemple.paliers[0].gestes[0], cle: 'ouvrir_ma_journee' }] }],
    })
    monter()
    await waitFor(() => expect(lirePriseEnMain).toHaveBeenCalled())
    await passer()
    expect(carte()).toBeNull()
  })
})
