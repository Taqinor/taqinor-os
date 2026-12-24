/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; jamais un bloc vide ni un état trompeur. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { poseReelle: vi.fn(), supprimerPoseReelle: vi.fn() } },
}))
vi.mock('../../../ui/confirm', () => ({ useConfirmDialog: () => ({ confirmDelete: () => Promise.resolve(true) }) }))

import calepinageApi from '../../../api/calepinageApi'
import PoseReelle from './PoseReelle'

const api = calepinageApi.calepinages
const EXEMPLE = exempleContrat('calepinage', 'calepinage_asbuilt_ecarts', 'exemple')
const rendre = () => render(<MemoryRouter><PoseReelle calepinageId={1} /></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('PoseReelle — lecture en échec', () => {
  it('première lecture en échec : « Réessayer » relit et affiche la grille', async () => {
    api.poseReelle.mockRejectedValueOnce(new Error('réseau')).mockResolvedValue({ data: EXEMPLE })
    rendre()
    expect(await screen.findByTestId('cal-pose-erreur-lecture')).toHaveTextContent('n’a pas pu être lue')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-pose-grille')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-pose-erreur-lecture')).toBeNull()
  })

  it('relecture en échec : la grille reste, dite « pas à jour »', async () => {
    const lignes = EXEMPLE.lignes.map((l, i) => (i === 0 ? { ...l, orphelin: true } : l))
    api.poseReelle.mockResolvedValueOnce({ data: { ...EXEMPLE, lignes } }).mockRejectedValue(new Error('réseau'))
    api.supprimerPoseReelle.mockResolvedValue({})
    rendre()
    await screen.findByTestId('cal-pose-grille')
    fireEvent.click(screen.getByTestId(`cal-pose-retirer-${lignes[0].zone_id ?? lignes[0].pan}`))
    expect(await screen.findByTestId('cal-pose-erreur-lecture')).toHaveTextContent('pas à jour')
    expect(screen.getByTestId('cal-pose-grille')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
