import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: apiMock }))

import SecuriteCompteSection from './SecuriteCompteSection'

const montrer = (enabled = false) => {
  apiMock.get.mockResolvedValue({ data: { enabled, recovery_codes_remaining: 0 } })
  return render(<MemoryRouter><SecuriteCompteSection /></MemoryRouter>)
}

describe('SecuriteCompteSection', () => {
  beforeEach(() => { apiMock.get.mockReset(); apiMock.post.mockReset() })

  it('TP-04 — les champs de mot de passe vides paraissent vides (aucun point avant la saisie)', async () => {
    const { container } = montrer(true)
    await screen.findByText(/Pour désactiver/)
    const champs = [...container.querySelectorAll('input[type="password"]')]
    expect(champs).toHaveLength(4)
    for (const champ of champs) {
      expect(champ.value).toBe('')
      expect(champ.getAttribute('placeholder') || '').toBe('')
    }
  })

  it('D-PP-18 — les appareils s’ouvrent dans « Mes appareils », sans deuxième liste ici', async () => {
    montrer()
    expect(await screen.findByRole('link', { name: /Voir où mon compte est ouvert/ })).toHaveAttribute('href', '/mes-appareils')
    expect(apiMock.get.mock.calls.map(([url]) => url)).toEqual(['/auth/2fa/status/'])
  })

  it('changer son mot de passe : chaque libellé mène à son champ, et un refus se dit une fois, en clair', async () => {
    montrer()
    for (const [nom, valeur] of [['Mot de passe actuel', 'a'], ['Nouveau mot de passe', 'b'], ['Confirmer le nouveau mot de passe', 'b']]) {
      const libelle = await screen.findByText(nom)
      expect(libelle.tagName).toBe('LABEL')
      expect(screen.getByLabelText(nom)).toHaveAttribute('id', libelle.htmlFor)
      fireEvent.change(screen.getByLabelText(nom), { target: { value: valeur } })
    }
    apiMock.post.mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '3566' }, data: {} } })
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/ }))
    await waitFor(() => expect(screen.getByText("Trop d'essais. Recommencez dans une heure.")).toBeInTheDocument())
    expect(apiMock.post.mock.calls[0][2]).toEqual({ suppressErrorToast: true })
  })
})
