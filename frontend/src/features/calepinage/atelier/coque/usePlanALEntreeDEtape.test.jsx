/* ACAL1422 — le cadrage à l'entrée d'étape se rejoue quand le tiroir (tablette, téléphone) se déplie ou se replie :
   la zone libre change (hauteurCouverteParTiroir lit le haut du tiroir), et la bulle de cause du glisse (ACAL551)
   lit les marges du DERNIER cadrage. Sans cela, l'une et l'autre gardaient l'ancienne zone. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('./cadrageZoneLibre', () => ({ cadrerDansZoneLibre: vi.fn() }))
vi.mock('../../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), parcours: vi.fn(), get: vi.fn(), explications: vi.fn(), pertes: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn() },
  },
}))
vi.mock('../../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import { cadrerDansZoneLibre } from './cadrageZoneLibre'
import { usePlanALEntreeDEtape } from './usePlanALEntreeDEtape'
import calepinageApi from '../../../../api/calepinageApi'
import CoqueAtelier from './CoqueAtelier'

const builder = { appliquerVue: vi.fn() }
const builderRef = { current: builder } // stable, comme le useRef de la coque
const rendre = (props) => renderHook((p) => usePlanALEntreeDEtape({
  builderRef, actif: true, cleEtape: 'toit', tiroir: true, deplie: false, builderApiCoque: builder, ...p,
}), { initialProps: props })
const laisserPasser = async (ms = 20) => {
  await vi.advanceTimersByTimeAsync(ms)
  await vi.advanceTimersByTimeAsync(20) // requestAnimationFrame (simulé à 16 ms)
}

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks() })
afterEach(() => { vi.useRealTimers() })

describe('usePlanALEntreeDEtape — la zone libre change avec le tiroir', () => {
  it('déplier le tiroir rejoue le cadrage (zone libre remesurée)', async () => {
    const { rerender } = rendre({})
    await laisserPasser()
    const avant = cadrerDansZoneLibre.mock.calls.length
    expect(avant).toBeGreaterThan(0)
    rerender({ deplie: true })
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(avant)
    const apresDeplie = cadrerDansZoneLibre.mock.calls.length
    rerender({ deplie: false }) // replier : la zone libre redevient l'autre
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(apresDeplie)
  })

  it('hors tiroir (bureau), « déplié » ne change rien : pas de cadrage en plus', async () => {
    const { rerender } = rendre({ tiroir: false })
    await laisserPasser()
    const avant = cadrerDansZoneLibre.mock.calls.length
    rerender({ tiroir: false, deplie: true })
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant)
  })

  it('une carte touchée par l’utilisateur n’est pas recadrée sous ses doigts', async () => {
    const carte = document.createElement('div')
    carte.id = 'rp9-map'
    document.body.appendChild(carte)
    try {
      const { rerender } = rendre({})
      carte.dispatchEvent(new Event('pointerdown'))
      await laisserPasser()
      expect(cadrerDansZoneLibre).not.toHaveBeenCalled()
      rerender({ deplie: true }) // un nouveau cycle : la carte est de nouveau libre, le tiroir vient de bouger
      await laisserPasser()
      expect(cadrerDansZoneLibre).toHaveBeenCalled()
    } finally { carte.remove() }
  })
})

/* ACAL2088 / ACAL1422 — la COQUE branche le crochet sur l'état réel du tiroir : au téléphone, déplier la poignée
   rejoue le cadrage (sans `deplie` passé au crochet, la zone libre garderait l'ancienne mesure). */
describe('CoqueAtelier — la poignée du tiroir rejoue le cadrage (ACAL2088)', () => {
  beforeEach(() => {
    vi.useRealTimers()
    window.matchMedia = (q) => ({ matches: q === '(max-width: 639px)', media: q, addEventListener() {}, removeEventListener() {} })
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    calepinageApi.calepinages.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
  })
  afterEach(() => { delete window.matchMedia })

  it('déplier la poignée du tiroir rappelle cadrerDansZoneLibre', async () => {
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" ecranProps={{ builderApi: builder }} retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: null }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    const panneau = () => document.querySelector('.cal-panneau-etape[data-tiroir="1"]')
    await waitFor(() => expect(panneau()).not.toBeNull())
    expect(panneau().getAttribute('data-deplie')).toBe('0')
    await new Promise((r) => setTimeout(r, 150)) // le cadrage d'entrée d'étape se pose et se calme
    const avant = cadrerDansZoneLibre.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }))
    await waitFor(() => expect(panneau().getAttribute('data-deplie')).toBe('1'))
    await waitFor(() => expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(avant))
  })
})
