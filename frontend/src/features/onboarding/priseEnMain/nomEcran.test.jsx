// C-08 — la carte nomme l'écran comme le menu le nomme.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import CartePriseEnMain from './CartePriseEnMain'
import { nomEcran, ouFaire } from './nomEcran'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: null })),
}))

describe('nom de l’écran', () => {
  it('vient du menu ; sans entrée de menu, le module servi', () => {
    expect(nomEcran({ chemin: '/crm/relances', module: 'Suivi des leads' })).toBe('Suivi des relances')
    expect(nomEcran({ chemin: '/ventes/paiements', module: 'Paiements' })).toBe('Encaissements')
    expect(nomEcran({ chemin: '/ventes/devis/nouveau', module: 'Devis' })).toBe('Devis')
  })

  it('un geste du chantier nomme son onglet (maquette TelJournee)', () => {
    expect(ouFaire({ cle: 'scanner_series', chemin: '/ma-journee' })).toBe('Sur le chantier, onglet N° de série.')
  })

  it('la carte dit « Dans Suivi des relances »', () => {
    render(<MemoryRouter><CartePriseEnMain donnees={contrat.exemple} variante="bureau" /></MemoryRouter>)
    const carte = screen.getByRole('complementary', { name: 'Ma prise en main' })
    expect(carte.textContent).toContain('Dans Suivi des relances.')
    expect(carte.textContent).not.toContain('Suivi des leads')
  })
})
