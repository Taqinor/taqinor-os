/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { masseLestage: vi.fn(), zonesLestage: vi.fn() } },
}))

import calepinageApi from '../../../api/calepinageApi'
import PanneauMasseLestage from './PanneauMasseLestage'

const api = calepinageApi.calepinages
const reponse = (variante) => reponseContrat('calepinage', 'calepinage_masse_lestage', variante)
const rendre = () => render(<MemoryRouter><PanneauMasseLestage calepinageId={1} /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('PanneauMasseLestage — lecture en échec', () => {
  it('première lecture en échec : « Réessayer » relit', async () => {
    api.masseLestage.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(reponse('exemple'))
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('n’ont pas pu être chargées')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('calx17-panneau')).toBeInTheDocument()
  })

  it('catalogue des zones en échec : le panneau reste, l’échec se dit et se relit', async () => {
    api.masseLestage.mockResolvedValue(reponse('exemple_zone'))
    api.zonesLestage.mockRejectedValue(new Error('réseau'))
    rendre()
    expect(await screen.findByTestId('calx362-catalogue-erreur')).toHaveTextContent('zones de la société')
    expect(screen.getByTestId('calx17-panneau')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(api.zonesLestage).toHaveBeenCalledTimes(2))
  })
})
