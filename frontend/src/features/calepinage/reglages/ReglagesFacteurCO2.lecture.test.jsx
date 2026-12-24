/* Lot 69 — facteur CO₂ : la lecture en échec se dit, avec « Réessayer ». */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

vi.mock('../../../api/calepinageApi', () => ({ default: { parametres: { facteurCo2: vi.fn() } } }))
vi.mock('../commun/useReglagesSociete', () => ({ usePeutReglerSociete: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import ReglagesFacteurCO2 from './ReglagesFacteurCO2'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ReglagesFacteurCO2 (lot 69)', () => {
  it('lecture en échec : « Réessayer » relit et rend la saisie', async () => {
    calepinageApi.parametres.facteurCo2.mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ data: { valeur_kg_kwh: '0.5', date: '2026-01-01', source: 'Démo', complet: true } })
    render(<ReglagesFacteurCO2 />)
    expect(await screen.findByTestId('facteur-co2-echec')).toHaveTextContent('n’a pas pu être lu.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByDisplayValue('Démo')).toBeEnabled())
    expect(screen.queryByTestId('facteur-co2-echec')).toBeNull()
  })
})
