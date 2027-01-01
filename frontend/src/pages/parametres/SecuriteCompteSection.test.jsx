import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: apiMock }))

import SecuriteCompteSection from './SecuriteCompteSection'

const servir = ({ deuxFacteurs = false, sessions = [] } = {}) => {
  apiMock.get.mockImplementation((url) => Promise.resolve({
    data: url === '/auth/2fa/status/' ? { enabled: deuxFacteurs, recovery_codes_remaining: 0 } : sessions,
  }))
}

describe('SecuriteCompteSection', () => {
  beforeEach(() => { apiMock.get.mockReset(); apiMock.post.mockReset() })

  it('TP-04 — les champs de mot de passe vides paraissent vides (aucun point avant la saisie)', async () => {
    servir({ deuxFacteurs: true })
    const { container } = render(<SecuriteCompteSection />)
    await screen.findByLabelText('Mot de passe actuel')
    const champs = [...container.querySelectorAll('input[type="password"]')]
    expect(champs).toHaveLength(4)
    for (const champ of champs) {
      expect(champ.value).toBe('')
      expect(champ.getAttribute('placeholder') || '').toBe('')
    }
  })
})
