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

  it('TR-66 — activer : le code d’abord, puis les codes de secours jusqu’à « C’est noté »', async () => {
    montrer()
    apiMock.post.mockResolvedValueOnce({ data: { secret: 'JBSWY3DP', otpauth_uri: 'otpauth://totp/x', qr_svg: '' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Activer la double vérification' }))
    const code = await screen.findByLabelText(/Tapez le code à 6 chiffres/)
    expect(screen.getByRole('link', { name: 'Ouvrir mon application' })).toHaveAttribute('href', 'otpauth://totp/x')
    expect(screen.getByText('JBSWY3DP')).toBeInTheDocument()
    const valider = screen.getByRole('button', { name: 'Activer' })
    expect(valider).toBeDisabled()

    fireEvent.change(code, { target: { value: '000000' } })
    apiMock.post.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Code invalide.' } } })
    fireEvent.click(valider)
    expect(await screen.findByRole('alert')).toHaveTextContent('Code invalide.')
    expect(code).toHaveAccessibleDescription('Code invalide.')
    expect(code).toHaveFocus()
    expect(code).toHaveValue('000000')

    apiMock.get.mockResolvedValue({ data: { enabled: true, recovery_codes_remaining: 2 } })
    apiMock.post.mockResolvedValueOnce({ data: { recovery_codes: ['AAAA-1111', 'BBBB-2222'] } })
    fireEvent.submit(code.form)
    expect(await screen.findByText('AAAA-1111')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Désactiver' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'C\'est noté' }))
    expect(screen.queryByText('AAAA-1111')).toBeNull()
    expect(screen.getByRole('button', { name: 'Désactiver' })).toBeInTheDocument()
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

  it('retirer la double vérification : trop d’essais se dit une fois, avec l’attente', async () => {
    apiMock.get.mockResolvedValue({ data: { enabled: true, recovery_codes_remaining: 8 } })
    render(<MemoryRouter><SecuriteCompteSection /></MemoryRouter>)
    const bouton = await screen.findByRole('button', { name: 'Désactiver' })
    fireEvent.change(screen.getAllByLabelText('Mot de passe').at(-1), { target: { value: 'faux' } })
    apiMock.post.mockClear()
    apiMock.post.mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '720' }, data: { detail: 'Trop de demandes.' } } })
    fireEvent.click(bouton)
    expect(await screen.findByRole('alert')).toHaveTextContent("Trop d'essais. Recommencez dans 12 minutes.")
    expect(screen.getByLabelText('Code à 6 chiffres')).toHaveAccessibleDescription(/Recommencez dans 12 minutes/)
    expect(apiMock.post.mock.calls[0][0]).toBe('/auth/2fa/disable/')
    expect(apiMock.post.mock.calls[0][2]).toEqual({ suppressErrorToast: true })
  })
})
