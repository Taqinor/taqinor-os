/* Nouveau fichier car : EtapeToit.test.jsx dépasse 2 000 lignes (mur) ; ces tests du lot 69 (toit-vide-2) portent
   sur deux fonctions PURES et un crochet de EtapeToit.helpers.js, sans le DOM du constructeur : la garde « aucun toit »
   de la coque lit le document servi (documentServiVide) puis l'outil (useDocumentADeQuoiPoser). */
import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import * as H from './EtapeToit.helpers'

describe('Lot 69 (toit-vide) — de quoi poser : un pan d’au moins 3 sommets ou une surface de pose', () => {
  const PAN = { id: 'area-1', vertices: [[0, 0], [10, 0], [10, 6]] }
  it('documentADeQuoiPoser : pans (zones ou areas), surfaces de pose seules, et les documents vides', () => {
    expect(H.documentADeQuoiPoser({ zones: [PAN] })).toBe(true)
    expect(H.documentADeQuoiPoser({ areas: [PAN] })).toBe(true)
    expect(H.documentADeQuoiPoser({ zones: [], poseSurfaces: [{ id: 'sol-1' }] })).toBe(true)
    expect(H.documentADeQuoiPoser({ zones: [{ id: 'area-1', vertices: [[0, 0], [1, 1]] }] })).toBe(false)
    expect(H.documentADeQuoiPoser({ zones: [{ id: 'area-1', vertices: [] }], poseSurfaces: [] })).toBe(false)
    for (const vide of [null, undefined, {}, [], 'x', { result: { panels: 12 } }]) expect(H.documentADeQuoiPoser(vide)).toBe(false)
  })

  it('documentServiVide : dans le doute (pan de forme inconnue, contour partiel) le document servi n’est PAS vide', () => {
    for (const vide of [null, undefined, {}, { zones: [] }, { zones: [{ id: 'area-1', vertices: [] }], poseSurfaces: [] }]) {
      expect(H.documentServiVide(vide)).toBe(true)
    }
    expect(H.documentServiVide({ zones: [PAN] })).toBe(false)
    expect(H.documentServiVide({ zones: [], poseSurfaces: [{ id: 'sol-1' }] })).toBe(false)
    expect(H.documentServiVide({ version: 2, zones: [{ id: 'z1' }] })).toBe(false)
    expect(H.documentServiVide({ schema_version: 2, result: { panels: 12, kwc: 8.64 } })).toBe(false)
    expect(H.documentServiVide({ schema_version: 2, result: { panels: 0 } })).toBe(true)
    expect(H.documentServiVide({ zones: [{ id: 'area-1', vertices: [[0, 0], [1, 1]] }] })).toBe(false)
  })

  it('useDocumentADeQuoiPoser : inconnu sans outil ou sans serializeLayout, lu tout de suite à la réception de l’outil', () => {
    const vide = { serializeLayout: () => ({ zones: [{ vertices: [] }] }) }
    const plein = { serializeLayout: () => ({ zones: [PAN] }) }
    const { result, rerender } = renderHook(({ api }) => H.useDocumentADeQuoiPoser(api), { initialProps: { api: null } })
    expect(result.current).toBeNull()
    rerender({ api: {} })
    expect(result.current).toBeNull()
    rerender({ api: vide })
    expect(result.current).toBe(false)
    rerender({ api: plein })
    expect(result.current).toBe(true)
    rerender({ api: null })
    expect(result.current).toBeNull()
  })
})
