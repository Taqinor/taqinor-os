/* Lot 69 — Allées : sans lecture, aucune écriture (elle remplacerait la section) et « Réessayer ». */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const get = vi.fn()
const update = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { parametres: { get: (...a) => get(...a), update: (...a) => update(...a) } },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))
const { default: ReglagesAllees } = await import('./ReglagesAllees')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ReglagesAllees — lecture en échec', () => {
  it('n’écrit rien, propose « Réessayer », puis affiche le défaut relu', async () => {
    get.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ data: { degagements: { allee_technique_m: 1.2 } } })
    render(<ReglagesAllees />)
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    fireEvent.click(screen.getByTestId('cal-allees-confirmer-societe'))
    expect(screen.getByTestId('cal-allees-enregistrer')).toBeDisabled()
    fireEvent.click(bouton)
    await waitFor(() => expect(document.getElementById('cal-allees-largeur')).toHaveValue('1.2'))
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(screen.getByTestId('cal-allees-enregistrer')).toBeEnabled()
    expect(update).not.toHaveBeenCalled()
  })
})
