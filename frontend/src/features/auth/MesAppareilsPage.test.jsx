import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

import api from '../../api/axios'
import MesAppareilsPage from './MesAppareilsPage'

const ICI = { id: 1, appareil: 'Chrome sur Windows', ip_address: null, created_at: '2027-01-01T08:00:00Z', is_current: true }
const AILLEURS = { id: 2, appareil: 'Safari sur iPhone', ip_address: '41.0.0.1', created_at: '2026-12-30T08:00:00Z', is_current: false }

describe('Mes appareils', () => {
  beforeEach(() => vi.clearAllMocks())

  it('déconnecter un appareil le retire de la liste et garde le mien', async () => {
    api.get.mockResolvedValueOnce({ data: [ICI, AILLEURS] }).mockResolvedValue({ data: [ICI] })
    api.post.mockResolvedValue({ data: {} })
    render(<MesAppareilsPage />)
    expect(await screen.findByText('Cet appareil')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Déconnecter Safari sur iPhone' }))
    expect(api.post).toHaveBeenCalledWith('/auth/sessions/2/revoke/')
    await waitFor(() => expect(screen.queryByText('Safari sur iPhone')).toBeNull())
    expect(screen.getByText('Chrome sur Windows')).toBeInTheDocument()
  })

  it('une panne offre « Réessayer », qui recharge', async () => {
    api.get.mockRejectedValueOnce(new Error('panne')).mockResolvedValue({ data: [ICI] })
    render(<MesAppareilsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Chrome sur Windows')).toBeInTheDocument()
  })
})
