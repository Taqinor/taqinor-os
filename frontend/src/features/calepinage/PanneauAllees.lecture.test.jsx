import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

/* Lot 69 — des réglages illisibles ne disent jamais « aucune allée n'est réglée » : échec dit, « Réessayer ». */
const get = vi.fn()
vi.mock('../../api/calepinageApi', () => ({ default: { parametres: { get: (...a) => get(...a) } } }))
vi.mock('./commun/useReglagesSociete', () => ({ usePeutReglerSociete: () => false }))

const { default: PanneauAllees } = await import('./PanneauAllees')

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('PanneauAllees — réglages de la société illisibles', () => {
  it('dit l’échec et propose « Réessayer », puis relit', async () => {
    get.mockRejectedValueOnce(new Error('500'))
    get.mockResolvedValue({ data: { degagements: { allee_technique_m: 0.9 } } })
    render(<PanneauAllees />)
    const avis = await screen.findByTestId('cal-allees-lecture-echec')
    expect(avis).toHaveTextContent('n’a pas pu être lu')
    expect(screen.queryByTestId('cal-allees-non-reglee')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await vi.waitFor(() => expect(screen.getByTestId('cal-allees-actuelle')).toHaveTextContent('0.9 m'))
    expect(screen.queryByTestId('cal-allees-lecture-echec')).toBeNull()
  })
})
