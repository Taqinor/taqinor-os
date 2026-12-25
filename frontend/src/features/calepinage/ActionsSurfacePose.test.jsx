import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import { espions } from '../../test/fixtures/calepinageApiMock'
import useDocumentCalepinage, { MESSAGE_ILLISIBLE } from './useDocumentCalepinage'

vi.mock('../../api/calepinageApi', async () => (await import('../../test/fixtures/calepinageApiMock')).apiDocument())

const { default: ActionsSurfacePose } = await import('./ActionsSurfacePose')

let relire
function Ecran() {
  const doc = useDocumentCalepinage(7)
  relire = doc.recharger
  const pose = { doc, surfaces: doc.document?.poseSurfaces ?? [], reponse: {}, choisirSurface: () => {} }
  return <ActionsSurfacePose pose={pose} persister prefixe="cal-terrain" libelles={{}} onCalculer={() => {}} />
}

const LECTURE = { data: { roof_layout: { poseSurfaces: [{ id: 's1', label: 'Champ Est' }] }, empreinte_document: 'E0' } }

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('ActionsSurfacePose — Lot 69, lecture en échec', () => {
  it('relecture en échec : surfaces gardées, « pas à jour », « Réessayer » relit', async () => {
    espions.layout.mockResolvedValue(LECTURE)
    render(<Ecran />)
    await screen.findByText('Champ Est')
    espions.layout.mockRejectedValue(new Error('500'))
    act(() => relire())
    expect(await screen.findByText(/pas à jour/)).toBeInTheDocument()
    expect(screen.getByText('Champ Est')).toBeInTheDocument()
    espions.layout.mockResolvedValue(LECTURE)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(espions.layout).toHaveBeenCalledTimes(3)
  })

  it('première lecture en échec : le motif et « Réessayer »', async () => {
    espions.layout.mockRejectedValue(new Error('500'))
    render(<Ecran />)
    expect(await screen.findByText(MESSAGE_ILLISIBLE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
