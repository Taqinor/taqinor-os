import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { espions } from '../../test/fixtures/calepinageApiMock'

vi.mock('../../api/calepinageApi', async () => (await import('../../test/fixtures/calepinageApiMock')).apiDocument())

// Le vrai hook ; on ne fait que capter `recharger` (l'onglet ne relit pas de lui-même).
let relire
vi.mock('./useDocumentCalepinage', async (importOriginal) => {
  const reel = await importOriginal()
  return {
    ...reel,
    default: (...a) => {
      const doc = reel.default(...a)
      relire = doc.recharger
      return doc
    },
  }
})

const { default: CourseSoleil } = await import('./CourseSoleil')

const ZONE = { id: 'z1', label: 'Pan Sud', vertices: [[-7.601, 33.599], [-7.599, 33.599], [-7.599, 33.601], [-7.601, 33.601]] }
const LECTURE = { data: { roof_layout: { pin: { lat: 33.6, lng: -7.6 }, zones: [ZONE] } } }

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

describe('CourseSoleil — Lot 69, lecture en échec', () => {
  it('relecture en échec : diagramme gardé, « pas à jour », « Réessayer » relit', async () => {
    espions.layout.mockResolvedValue(LECTURE)
    render(<MemoryRouter><CourseSoleil calepinageId={7} /></MemoryRouter>)
    await screen.findByTestId('cal-sundiagram')
    espions.layout.mockRejectedValue(new Error('500'))
    act(() => relire())
    expect(await screen.findByText(/pas à jour/)).toBeInTheDocument()
    expect(screen.getByTestId('cal-sundiagram')).toBeInTheDocument()
    expect(screen.queryByText(/Latitude du site inconnue/)).not.toBeInTheDocument()
    espions.layout.mockResolvedValue(LECTURE)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(screen.getByTestId('cal-sundiagram')).toBeInTheDocument()
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(espions.layout).toHaveBeenCalledTimes(3)
  })
})
