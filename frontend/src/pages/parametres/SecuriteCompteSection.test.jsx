import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: apiMock }))

import SecuriteCompteSection from './SecuriteCompteSection'

const servir = ({ deuxFacteurs = false } = {}) => {
  apiMock.get.mockImplementation((url) => Promise.resolve({
    data: url === '/auth/2fa/status/' ? { enabled: deuxFacteurs, recovery_codes_remaining: 0 } : [],
  }))
}
const afficher = () => render(<MemoryRouter><SecuriteCompteSection /></MemoryRouter>)

describe('SecuriteCompteSection', () => {
  beforeEach(() => { apiMock.get.mockReset(); apiMock.post.mockReset() })

  it('TP-04 — les champs de mot de passe vides paraissent vides (aucun point avant la saisie)', async () => {
    servir({ deuxFacteurs: true })
    const { container } = afficher()
    await screen.findByLabelText('Mot de passe actuel')
    const champs = [...container.querySelectorAll('input[type="password"]')]
    expect(champs).toHaveLength(4)
    for (const champ of champs) {
      expect(champ.value).toBe('')
      expect(champ.getAttribute('placeholder') || '').toBe('')
    }
  })

  it('C1 — les appareils ne sont plus listés ici : un lien mène à « Mes appareils »', async () => {
    servir()
    afficher()
    expect(await screen.findByRole('link', { name: 'Mes appareils' })).toHaveAttribute('href', '/mes-appareils')
    expect(apiMock.get).not.toHaveBeenCalledWith('/auth/sessions/')
    expect(screen.queryByRole('button', { name: /Révoquer/ })).toBeNull()
  })

  it('C9 — la clé de la double authentification se copie d’un geste', async () => {
    servir()
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    apiMock.post.mockResolvedValue({ data: { secret: 'CLESECRETE', qr_svg: '' } })
    afficher()
    fireEvent.click(await screen.findByRole('button', { name: 'Activer la double authentification' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Copier la clé' }))
    expect(await screen.findByRole('button', { name: 'Clé copiée' })).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith('CLESECRETE')
    vi.unstubAllGlobals()
  })
})
