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

const rendre = () => render(
  <Provider store={configureStore({ reducer: { auth: (s = { user: { username: 'Hamza' }, role_nom: 'Technicien' }) => s } })}>
    <MemoryRouter><MonCompte /></MemoryRouter>
  </Provider>,
)

describe('Mon compte (TP-01)', () => {
  beforeEach(() => {
    apiMock.get.mockReset()
    apiMock.get.mockImplementation((url) => Promise.resolve({
      data: url === '/auth/2fa/status/' ? { enabled: false } : [],
    }))
  })

  it('mot de passe en premier, puis double vérification, notifications, appareils', async () => {
    const { container } = rendre()
    await screen.findByText('Double vérification')
    const texte = container.textContent
    const rangs = ['Mon mot de passe', 'Double vérification', 'Mes notifications', 'Mes appareils']
      .map(t => texte.indexOf(t))
    expect(rangs.every(r => r >= 0)).toBe(true)
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs)
    expect(screen.getByRole('link', { name: /Mes notifications/ })).toHaveAttribute('href', '/parametres/notifications')
    expect(texte).toContain('Hamza · Technicien')
  })

  it('D-PP-18 — les appareils s’ouvrent dans « Mes appareils », sans deuxième liste ici', async () => {
    rendre()
    expect(await screen.findByRole('link', { name: /Mes appareils/ })).toHaveAttribute('href', '/mes-appareils')
    expect(apiMock.get).not.toHaveBeenCalledWith('/auth/sessions/')
  })

  it('un seul bouton doré : « Changer mon mot de passe »', async () => {
    const { container } = rendre()
    await screen.findByRole('button', { name: 'Activer' })
    const dores = [...container.querySelectorAll('button')].filter(b => b.classList.contains('bg-primary'))
    expect(dores.map(b => b.textContent.trim())).toEqual(['Changer mon mot de passe'])
  })

  it('l’adresse /mon-compte est ouverte à tout compte connecté et porte son titre', () => {
    const routeur = readFileSync(resolve(cwd(), 'src/router/index.jsx'), 'utf8')
    expect(routeur).toMatch(/path: '\/mon-compte', loader: authLoader,/)
    expect(titleFor('/mon-compte')).toBe('Mon compte')
  })
})
