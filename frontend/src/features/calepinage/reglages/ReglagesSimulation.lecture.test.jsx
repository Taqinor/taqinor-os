/* Lot 69 — Réglages simulation : « Réessayer » sur un premier échec ; une relecture ratée ne vide pas la page. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { espions } from '../../../test/fixtures/calepinageApiMock'

vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/calepinageApiMock')).apiParametres({ recalculer: true }))
vi.mock('../../../hooks/useHasPermission', async () => (await import('../../../test/fixtures/calepinageApiMock')).permissionMock())
// Seul le geste qui redemande la lecture compte ici.
vi.mock('./DemarrageRapide', () => ({ default: ({ onChange }) => <button type="button" onClick={onChange}>relire-profil</button> }))
for (const nom of ['ReglagesSite', 'ReglagesFacteurCO2', 'ReglagesGabaritsObstacle', 'ReglagesNorme']) {
  vi.doMock(`./${nom}`, () => ({ default: () => null }))
}
const { default: ReglagesSimulation } = await import('./ReglagesSimulation')
const REGLAGES = () => ({ data: exempleContrat('calepinage', 'parametres_calepinage') })

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ReglagesSimulation — lecture en échec', () => {
  it('premier échec : « Réessayer » relit et montre la page ; relecture ratée : la page reste, « pas à jour »', async () => {
    espions.getParametres.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(REGLAGES())
      .mockRejectedValue(new Error('x'))
    render(<ReglagesSimulation />)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    fireEvent.click(await screen.findByText('relire-profil'))
    expect(await screen.findByText(/pas à jour/)).toBeInTheDocument()
    expect(screen.getByText('relire-profil')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
