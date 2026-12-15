import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import ChargesAjoutees from './ChargesAjoutees'

afterEach(() => { cleanup() })

describe('ChargesAjoutees (ACAL781)', () => {
  const conso = () => exempleContrat('calepinage', 'calepinage_simulation', 'exemple').consommation

  it('ACAL781 — une charge non prévue ni plafonnée ne porte aucune des deux mentions', () => {
    render(<ChargesAjoutees consommation={conso()} />)
    const detail = screen.getByTestId('calx-charge-vehicule')
    expect(detail).not.toHaveTextContent('prévue')
    expect(detail).not.toHaveTextContent('plafonnée')
  })

  it('ACAL781 — les deux mentions apparaissent quand les drapeaux servis sont vrais', () => {
    const c = conso()
    c.charges[0].planifie = true
    c.charges[0].plafonnee = true
    render(<ChargesAjoutees consommation={c} />)
    const detail = screen.getByTestId('calx-charge-vehicule')
    expect(detail).toHaveTextContent('prévue')
    expect(detail).toHaveTextContent('plafonnée par la borne')
  })
})
