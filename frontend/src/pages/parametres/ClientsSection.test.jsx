import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup } from '@testing-library/react'

/* TP-42 — les champs personnalisés s'écrivent par l'administrateur seul. */

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }))
vi.mock('../../api/axios', () => ({ default: { get: apiGet } }))
vi.mock('../../api/customFieldsApi', () => ({ default: { saveDef: vi.fn(), deleteDef: vi.fn() } }))

import ClientsSection from './ClientsSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const monter = async (auth) => {
  apiGet.mockResolvedValue({ data: [{ id: 1, code: 'ice', libelle: 'Secteur', type: 'text', actif: true }] })
  renderAvecAuth(<ClientsSection />, auth)
  await screen.findByText('Secteur')
}

describe('TP-42 champs personnalisés des clients', () => {
  it('responsable : phrase, ni ajout ni suppression', async () => {
    await monter({ role: 'responsable', role_nom: 'Chef', permissions: ['parametres_modifier'] })
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Libellé du champ')).toBeNull()
    expect(screen.queryByRole('button', { name: /Supprimer/ })).toBeNull()
    expect(screen.getByRole('switch')).toBeDisabled()
  })

  it('administrateur : rien ne change', async () => {
    await monter({ role: 'admin', role_nom: null, permissions: [] })
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
    expect(screen.getByPlaceholderText('Libellé du champ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Supprimer le champ/ })).toBeInTheDocument()
  })
})

describe('champs personnalisés, lecture ratée', () => {
  it('montre l’échec et « Réessayer », sans liste ni formulaire', async () => {
    apiGet.mockRejectedValue(new Error('boom'))
    renderAvecAuth(<ClientsSection />, { role: 'admin', role_nom: null, permissions: [] })
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.queryByText(/Aucun champ/)).toBeNull()
    expect(screen.queryByPlaceholderText('Libellé du champ')).toBeNull()
  })
})
