import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { titleFor } from '../../components/layout/routes.meta'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: apiMock }))

import MonCompte from './MonCompte'

const appareils = [
  { id: 1, user_agent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/131.0.0.0 Mobile Safari/537.36', is_current: true, last_seen_at: '2027-01-01T10:00:00Z' },
  { id: 2, user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', is_current: false, last_seen_at: '2026-12-30T18:10:00Z' },
]

const rendre = () => render(
  <Provider store={configureStore({ reducer: { auth: (s = { user: { username: 'Hamza' }, role_nom: 'Technicien' }) => s } })}>
    <MemoryRouter><MonCompte /></MemoryRouter>
  </Provider>,
)

describe('Mon compte (TP-01)', () => {
  beforeEach(() => {
    apiMock.get.mockReset()
    apiMock.get.mockImplementation((url) => Promise.resolve({
      data: url === '/auth/2fa/status/' ? { enabled: false } : appareils,
    }))
  })

  it('mot de passe en premier, puis double vérification, notifications, appareils', async () => {
    const { container } = rendre()
    await screen.findByText('Ordinateur Windows, Edge')
    await screen.findByText('Double vérification')
    const texte = container.textContent
    const rangs = ['Mon mot de passe', 'Double vérification', 'Mes notifications', 'Mes appareils connectés']
      .map(t => texte.indexOf(t))
    expect(rangs.every(r => r >= 0)).toBe(true)
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs)
    expect(screen.getByRole('link', { name: /Mes notifications/ })).toHaveAttribute('href', '/parametres/notifications')
    expect(screen.getByText('Cet appareil, maintenant')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Déconnecter' })).toHaveLength(1)
    expect(texte).toContain('Hamza · Technicien')
  })

  it('un seul bouton doré : « Changer mon mot de passe »', async () => {
    const { container } = rendre()
    await screen.findByRole('button', { name: 'Activer' })
    await screen.findByText('Ordinateur Windows, Edge')
    const dores = [...container.querySelectorAll('button')].filter(b => b.classList.contains('bg-primary'))
    expect(dores.map(b => b.textContent.trim())).toEqual(['Changer mon mot de passe'])
  })

  it('l’adresse /mon-compte est ouverte à tout compte connecté et porte son titre', () => {
    const routeur = readFileSync(resolve(cwd(), 'src/router/index.jsx'), 'utf8')
    expect(routeur).toMatch(/path: '\/mon-compte', loader: authLoader,/)
    expect(titleFor('/mon-compte')).toBe('Mon compte')
  })
})
