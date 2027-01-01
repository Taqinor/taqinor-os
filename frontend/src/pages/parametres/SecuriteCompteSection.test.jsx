import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
const { default: api } = await import('../../api/axios')
const { default: SecuriteCompteSection } = await import('./SecuriteCompteSection')

describe('changer son mot de passe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.get.mockResolvedValue({ data: [] })
  })

  it('chaque libellé mène à son champ, et un refus se dit une fois, en clair', async () => {
    render(<SecuriteCompteSection />)
    for (const [nom, valeur] of [['Mot de passe actuel', 'a'], ['Nouveau mot de passe', 'b'], ['Confirmer le nouveau mot de passe', 'b']]) {
      const libelle = await screen.findByText(nom)
      expect(libelle.tagName).toBe('LABEL')
      expect(screen.getByLabelText(nom)).toHaveAttribute('id', libelle.htmlFor)
      fireEvent.change(screen.getByLabelText(nom), { target: { value: valeur } })
    }
    api.post.mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '3566' }, data: {} } })
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/ }))
    await waitFor(() => expect(screen.getByText("Trop d'essais. Recommencez dans une heure.")).toBeInTheDocument())
    expect(api.post.mock.calls[0][2]).toEqual({ suppressErrorToast: true })
  })
})
