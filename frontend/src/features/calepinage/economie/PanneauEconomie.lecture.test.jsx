/* Lot 69 — Économie : chacune des trois lectures en échec se dit, avec « Réessayer ». */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { get: vi.fn(), resultat: vi.fn(), explications: vi.fn(() => Promise.resolve({ data: {} })) } },
}))
vi.mock('../../../api/ventesApi', () => ({ default: { getEconomieDevis: vi.fn() } }))

import calepinageApi from '../../../api/calepinageApi'
import ventesApi from '../../../api/ventesApi'
import PanneauEconomie from './PanneauEconomie'

const detail = () => reponseContrat('calepinage', 'calepinage_detail', 'exemple')
const PANNE = { response: { status: 500, data: {} } }
const rendre = () => render(<MemoryRouter><PanneauEconomie calepinageId={1} /></MemoryRouter>)
const reessayer = () => fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

beforeEach(() => {
  calepinageApi.calepinages.get.mockResolvedValue(detail())
  calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple_vide'))
  ventesApi.getEconomieDevis.mockResolvedValue(reponseContrat('ventes', 'ventes_economie', 'exemple_vide'))
})
afterEach(() => { cleanup(); vi.resetAllMocks() })

describe('PanneauEconomie — lectures en échec (lot 69)', () => {
  it('calepinage', async () => {
    calepinageApi.calepinages.get.mockRejectedValueOnce(PANNE)
    rendre()
    expect(await screen.findByTestId('calx289-erreur')).toHaveTextContent('Calepinage indisponible.')
    reessayer()
    expect(await screen.findByTestId('calx289-bloc')).toBeInTheDocument()
  })

  it('bloc économie', async () => {
    ventesApi.getEconomieDevis.mockRejectedValueOnce(PANNE)
    rendre()
    expect(await screen.findByTestId('calx289-erreur-economie')).toHaveTextContent('Bloc économie indisponible.')
    reessayer()
    expect(await screen.findByTestId('calx289-bloc')).toBeInTheDocument()
  })

  it('production simulée : le bloc reste, l’échec est dit', async () => {
    calepinageApi.calepinages.resultat.mockRejectedValueOnce(PANNE)
    rendre()
    expect(await screen.findByTestId('calx289-erreur-production')).toHaveTextContent('Production simulée indisponible.')
    expect(screen.getByTestId('calx289-bloc')).toBeInTheDocument()
    reessayer()
    await waitFor(() => expect(screen.queryByTestId('calx289-erreur-production')).toBeNull())
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2)
  })
})
