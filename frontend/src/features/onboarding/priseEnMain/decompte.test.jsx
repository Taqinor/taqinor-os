// C-17 (K21) — un seul décompte, et un palier « tout déjà su » se lit réglé.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import BienvenuePage from './BienvenuePage'
import CartePriseEnMain from './CartePriseEnMain'
import PanneauAide from './PanneauAide'
import { decompte, heure } from './commun'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: null })),
}))

const [jour1, semaine, ensuite] = contrat.exemple.paliers
const semaineSue = { ...semaine, faits: 0, total: 0, gestes: semaine.gestes.map((g) => ({ ...g, etat: 'sait_deja', preuve: 'Coché par Reda' })) }
const SU = { ...contrat.exemple, paliers: [jour1, semaineSue, ensuite] }

describe('decompte', () => {
  it('faits, déjà sus et restants ; un « savait déjà » n’est ni l’un ni l’autre', () => {
    expect(decompte(jour1.gestes)).toMatchObject({ faits: 2, sus: 1, total: 3, restants: 1, fini: false, texte: '2 sur 3 · 1 déjà su' })
    expect(decompte(semaineSue.gestes)).toMatchObject({ faits: 0, sus: 5, total: 0, restants: 0, fini: false, texte: '5 déjà sus' })
    expect(decompte(ensuite.gestes).texte).toBe('0 sur 2')
    expect(decompte([]).texte).toBe('')
  })

  it('la carte : le palier tout déjà su dit « 5 déjà sus », jamais « 0 sur 0 » ni « 0 geste »', async () => {
    render(<MemoryRouter><CartePriseEnMain donnees={SU} variante="bureau" /></MemoryRouter>)
    const carte = screen.getByRole('complementary', { name: 'Ma prise en main' })
    expect(within(carte).getByRole('button', { name: /Cette semaine/ })).toHaveTextContent('5 déjà sus')
    // Maquette `Main` : « 2 sur 3 aujourd'hui » — le geste déjà su se lit sur sa ligne.
    expect(carte.textContent).toContain('2 sur 3 aujourd\'hui')
    expect(carte.textContent).not.toContain('1 déjà su')
    expect(carte.textContent).not.toMatch(/0 sur 0|0 geste/)
  })

  it('l’aide : le même décompte', () => {
    render(<MemoryRouter><PanneauAide donnees={SU} ecran="/apps" onFermer={() => {}} /></MemoryRouter>)
    const aide = screen.getByRole('complementary', { name: 'Aide' }).textContent
    expect(aide).toContain('2 sur 3 aujourd’hui')
    expect(aide).not.toContain('1 déjà su')
  })

  it('l’écran de fin : « 5 déjà sus », sans vert', async () => {
    const valide = contrat.exemple_valide
    const paliers = valide.paliers.map((p) => (p.cle !== 'cette_semaine' ? { ...p, gestes: p.gestes.filter((g) => g.etat !== 'nouveau') } : {
      ...p, faits: 0, total: 0, termine_le: null, gestes: p.gestes.map((g) => ({ ...g, etat: 'sait_deja', preuve: 'Coché par Reda' })),
    }))
    const store = configureStore({ reducer: { auth: (s = { user: {} }) => s } })
    render(<Provider store={store}><MemoryRouter><BienvenuePage lire={() => Promise.resolve({ ...valide, paliers })} /></MemoryRouter></Provider>)
    const semaineVue = await screen.findByRole('region', { name: 'Cette semaine' })
    const compte = within(semaineVue).getByText('5 déjà sus')
    expect(compte.className).not.toContain('--v)')
    expect(screen.queryByText(/0 sur 0/)).not.toBeInTheDocument()
  })
})

it('A5-03 — après minuit, l’heure 0 reste écrite (« 0 h 36 », jamais « h 36 »)', () => {
  // Deux instants à une heure d’écart : l’un des deux tombe à 0 h au Maroc.
  for (const iso of ['2026-12-26T23:36:00Z', '2026-12-27T00:36:00Z']) expect(heure(iso)).toMatch(/^\d{1,2} h 36$/)
})
