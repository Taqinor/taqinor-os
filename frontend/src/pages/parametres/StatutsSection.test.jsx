import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('../../api/parametresApi', () => ({
  default: { getStatutsEffective: vi.fn(), saveStatuts: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import StatutsSection from './StatutsSection'

// TP-11 — une lecture ratée ne laisse ni liste vide ni « Enregistrer ».
describe('TP-11 statuts illisibles', () => {
  afterEach(cleanup)

  it('dit « Chargement impossible » par liste, sans « Enregistrer », puis relit', async () => {
    parametresApi.getStatutsEffective.mockImplementation(
      () => Promise.reject({ response: { status: 500 } }))
    render(<StatutsSection />)
    expect(await screen.findAllByText('Chargement impossible.')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    parametresApi.getStatutsEffective.mockImplementation(() => Promise.resolve({
      data: { results: [{ cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }] },
    }))
    screen.getAllByRole('button', { name: 'Réessayer' }).forEach(b => fireEvent.click(b))
    expect(await screen.findAllByDisplayValue('Ouvert')).toHaveLength(3)
    expect(screen.queryByText('Chargement impossible.')).toBeNull()
  })
})
