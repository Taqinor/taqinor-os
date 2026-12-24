/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { releve: vi.fn(), layout: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import BandeauReleveToit from './BandeauReleveToit'

const api = calepinageApi.calepinages
const M_LAT = 1 / 111320
const M_LNG = M_LAT / Math.cos((33.5 * Math.PI) / 180)
const TOIT = { data: { roof_layout: { zones: [{ id: 'z1',
  vertices: [[0, 0], [12, 0], [12, 8], [0, 8]].map(([x, y]) => [-7.6 + x * M_LNG, 33.5 + y * M_LAT]) }] } } }
const chaine = (nom, valeur) => ({ nom, total_mesure: null, tolerance_m: null, cotes: [{ nom, valeur }] })
const RELEVE = { data: { releve_courant_id: 9, releves: [{ id: 9, releve_le: '2026-12-18',
  chaines: [chaine('Longueur', 12.6), chaine('Largeur', 8.1)] }] } }
const element = (rechargerLe) => <MemoryRouter><BandeauReleveToit calepinageId={7} rechargerLe={rechargerLe} /></MemoryRouter>

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('BandeauReleveToit — lecture en échec', () => {
  it('première lecture en échec : dite, « Réessayer » relit et affiche l’écart', async () => {
    api.releve.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(RELEVE)
    api.layout.mockResolvedValue(TOIT)
    render(element('a'))
    expect(await screen.findByRole('alert')).toHaveTextContent('La comparaison au relevé de terrain n’a pas pu être lue.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-releve-differe')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('relecture en échec : l’écart reste, dit « pas à jour »', async () => {
    api.releve.mockResolvedValueOnce(RELEVE).mockRejectedValue(new Error('réseau'))
    api.layout.mockResolvedValue(TOIT)
    const { rerender } = render(element('a'))
    await screen.findByTestId('cal-releve-differe')
    rerender(element('b'))
    expect(await screen.findByRole('alert')).toHaveTextContent('pas à jour')
    expect(screen.getByTestId('cal-releve-differe')).toBeInTheDocument()
  })
})
