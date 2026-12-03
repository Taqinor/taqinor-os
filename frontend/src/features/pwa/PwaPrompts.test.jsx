// ACAL1277 — la croix du bandeau « Installer Taqinor OS » est une cible tactile
// d'au moins 44 × 44 px (règle maison), pas 24 × 44. Le bandeau est RENDU
// (iPhone : consigne affichée d'emblée) et on lit le style posé sur le bouton.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import PwaPrompts from './PwaPrompts'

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
