// ACAL1277 — la croix du bandeau « Installer Taqinor OS » est une cible tactile
// d'au moins 44 × 44 px (règle maison), pas 24 × 44. Le bandeau est RENDU
// (iPhone : consigne affichée d'emblée) et on lit le style posé sur le bouton.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import PwaPrompts from './PwaPrompts'

afterEach(() => { cleanup(); document.querySelectorAll('.cal-coque, .cal-tel').forEach((n) => n.remove()) })

describe('ACAL1277 — croix du bandeau d’installation', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')
  })

  it('mesure au moins 44 × 44 px', () => {
    render(<PwaPrompts />)
    const croix = screen.getByRole('button', { name: 'Fermer' })
    expect(parseFloat(croix.style.minWidth)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(croix.style.minHeight)).toBeGreaterThanOrEqual(44)
  })
})

// ACAL1824 — dans l'atelier calepinage, le bandeau ne couvre jamais la barre du bas.
describe('ACAL1824 — bandeau d’installation et atelier calepinage', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')
  })

  it('se tait tant que l’atelier est monté et revient ensuite', async () => {
    render(<PwaPrompts />)
    expect(screen.queryByRole('dialog', { name: 'Installer Taqinor OS' })).not.toBeNull()
    const atelier = document.createElement('div')
    atelier.className = 'cal-coque'
    await act(async () => { document.body.appendChild(atelier); await Promise.resolve() })
    expect(screen.queryByRole('dialog', { name: 'Installer Taqinor OS' })).toBeNull()
    await act(async () => { atelier.remove(); await Promise.resolve() })
    expect(screen.queryByRole('dialog', { name: 'Installer Taqinor OS' })).not.toBeNull()
  })

  it('se tait aussi sur l’écran téléphone du relevé (`.cal-tel`, sans `.cal-coque`) : sa barre du bas reste visible', async () => {
    render(<PwaPrompts />)
    expect(screen.queryByRole('dialog', { name: 'Installer Taqinor OS' })).not.toBeNull()
    const releve = document.createElement('div')
    releve.className = 'cal-tel cal-tel-releve'
    await act(async () => { document.body.appendChild(releve); await Promise.resolve() })
    expect(screen.queryByRole('dialog', { name: 'Installer Taqinor OS' })).toBeNull()
    await act(async () => { releve.remove(); await Promise.resolve() })
    expect(screen.queryByRole('dialog', { name: 'Installer Taqinor OS' })).not.toBeNull()
  })
})
