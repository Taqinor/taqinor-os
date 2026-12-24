/* Lot 69 — « Mois par mois » : la série horaire en panne se dit, avec « Réessayer » (la bascule ne disparaît pas en silence). */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { exportCsv: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import { MoisParMois } from './GraphiqueMensuel'

const CSV = 'annee;mois;jour;heure;production_kw\n2021;6;1;12;4,5\n'
afterEach(() => { cleanup(); vi.clearAllMocks() })
const rendre = () => render(
  <MemoryRouter>
    <MoisParMois calepinageId={1} data={exempleContrat('calepinage', 'calepinage_resultat', 'exemple')} />
  </MemoryRouter>)

describe('MoisParMois (lot 69)', () => {
  it('lecture en panne : dit, « Réessayer » relit et la bascule arrive', async () => {
    calepinageApi.calepinages.exportCsv.mockRejectedValueOnce({ response: { status: 500 } }).mockResolvedValue({ data: CSV })
    rendre()
    expect(await screen.findByTestId('cal-res-mois-echec')).toHaveTextContent('La journée type n’a pas pu être lue.')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Journée type' })).toBeInTheDocument()
    expect(screen.queryByTestId('cal-res-mois-echec')).toBeNull()
  })

  it('refus du serveur (400) : pas de bascule, rien à réessayer (ACAL1832)', async () => {
    calepinageApi.calepinages.exportCsv.mockRejectedValue({ response: { status: 400, data: {} } })
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.exportCsv).toHaveBeenCalled())
    await new Promise((r) => { setTimeout(r, 0) })
    expect(screen.queryByTestId('cal-res-mois-echec')).toBeNull()
  })
})
