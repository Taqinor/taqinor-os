/* ACAL1422 — le cadrage à l'entrée d'étape se rejoue quand le tiroir (tablette, téléphone) se déplie ou se replie :
   la zone libre change (hauteurCouverteParTiroir lit le haut du tiroir), et la bulle de cause du glisse (ACAL551)
   lit les marges du DERNIER cadrage. Sans cela, l'une et l'autre gardaient l'ancienne zone. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'

vi.mock('./cadrageZoneLibre', () => ({ cadrerDansZoneLibre: vi.fn() }))

import { cadrerDansZoneLibre } from './cadrageZoneLibre'
import { usePlanALEntreeDEtape } from './usePlanALEntreeDEtape'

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
