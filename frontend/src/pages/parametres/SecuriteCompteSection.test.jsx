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

  it('TP-05 — un appareil connecté se lit en clair, jamais la chaîne technique', async () => {
    const ua = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
    servir({ sessions: [{ id: 1, user_agent: ua, ip_address: '10.0.0.1', is_current: true, last_seen_at: '2027-01-01T10:00:00Z' }] })
    render(<SecuriteCompteSection />)
    expect(await screen.findByText('Téléphone Android, Chrome')).toBeInTheDocument()
    expect(screen.queryByText(ua)).toBeNull()
  })
})

describe('Sessions à 320 px', () => {
  it('le nom d’un appareil connecté n’est pas coupé', async () => {
    servir({ sessions: [{ id: 1, user_agent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/131.0 Mobile', ip_address: '10.0.0.1', is_current: true, last_seen_at: '2027-01-01T10:00:00Z' }] })
    render(<SecuriteCompteSection />)
    expect(await screen.findByText(/Téléphone Android/)).not.toHaveClass('truncate')
  })
})
