/* Lot 69 — les lectures de l'affectation des chaînes en échec se disent, avec « Réessayer » ; le lu reste. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), evaluerElectrique: vi.fn(), entreeElectrique: vi.fn(), layout: vi.fn(),
      pretAEnvoyer: vi.fn(() => Promise.resolve({ data: null })),
      explications: vi.fn(() => Promise.resolve({ data: { entrees: [] } })),
    },
  },
}))

import calepinageApi from '../../../api/calepinageApi'
import AffectationChaines from './AffectationChaines'

const api = calepinageApi.calepinages
const resultat = () => reponseContrat('calepinage', 'calepinage_resultat', 'exemple')
const rendre = () => render(<MemoryRouter><AffectationChaines calepinageId={1} /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.resultat.mockResolvedValue(resultat())
  api.evaluerElectrique.mockResolvedValue({ data: { publication: null, modules_sous_seuil: [] } })
  api.entreeElectrique.mockResolvedValue({ data: { entree: {} } })
  api.layout.mockResolvedValue({ data: { roof_layout: null } })
})
afterEach(cleanup)

const reessayer = () => fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

describe('AffectationChaines — lectures en échec', () => {
  it('résultat : un premier échec se dit avec « Réessayer » qui relit', async () => {
    api.resultat.mockRejectedValueOnce(new Error('500'))
    rendre()
    expect(await screen.findByTestId('cal234-erreur')).toHaveTextContent('Affectation indisponible.')
    reessayer()
    expect(await screen.findByTestId('cal234-ecran')).toBeInTheDocument()
  })

  it('affectations enregistrées non relues : dit, « Réessayer » relit', async () => {
    api.entreeElectrique.mockRejectedValueOnce(new Error('500'))
    rendre()
    expect(await screen.findByTestId('cal234-entree-illisible'))
      .toHaveTextContent('Les affectations enregistrées n’ont pas pu être relues')
    expect(screen.getByTestId('cal234-ecran')).toBeInTheDocument()
    reessayer()
    await waitFor(() => expect(screen.queryByTestId('cal234-entree-illisible')).toBeNull())
    expect(api.entreeElectrique).toHaveBeenCalledTimes(2)
  })

  it('dessin du toit non lu : « Réessayer » relit', async () => {
    api.layout.mockRejectedValueOnce(new Error('500'))
    rendre()
    expect(await screen.findByTestId('cal234-dessin-illisible'))
      .toHaveTextContent('La disposition des modules sur le toit n’a pas pu être lue')
    reessayer()
    await waitFor(() => expect(screen.queryByTestId('cal234-dessin-illisible')).toBeNull())
    expect(api.layout).toHaveBeenCalledTimes(2)
  })
})
