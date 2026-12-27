import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./copieTerrain', () => ({ lireSecurite: vi.fn(), suivreSecurite: vi.fn(() => () => {}) }))

import { notifyOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { FIELD_OPS, fieldOutbox } from '../offline/fieldOutbox'
import { lireSecurite, suivreSecurite } from './copieTerrain'
import { usePhotoSecurite, useSecuriteDuJour } from './photoSecurite'
import { arretAvecSaisies } from './saisiesEnAttente'

const signature = (plus) => ({
  client_op_id: 'sig-1', op_type: FIELD_OPS.SIGNER_SAFETY, client_ts: '2026-12-26T09:00:00Z',
  payload: { intervention: 7 }, ...plus,
})
let file
const poser = (ops) => act(async () => { file = ops; notifyOfflineOutboxChange() })

beforeEach(() => {
  file = []
  vi.spyOn(fieldOutbox, 'pending').mockImplementation(async () => file)
  // Les consignes lues (réseau ou copie du téléphone) : pas encore signées pour le serveur.
  let noter
  suivreSecurite.mockImplementation((f) => { noter = f; return () => {} })
  lireSecurite.mockImplementation(async (id) => noter(id, { signe: false, items: [] }))
})
afterEach(() => vi.restoreAllMocks())

describe('photo et signature gardée sur le téléphone', () => {
  it("la signature gardée ouvre la photo, reste acquise une fois partie, et la referme si le serveur la refuse", async () => {
    const { result } = renderHook(() => usePhotoSecurite(7))
    await waitFor(() => expect(result.current.motif).toBe('Photo possible une fois la sécurité signée.'))
    await poser([signature()])
    await waitFor(() => expect(result.current).toMatchObject({ motif: null, ferme: false }))
    await poser([])
    expect(result.current.ferme).toBe(false)
    await poser([signature({ serverError: 'Points non cochés' })])
    await waitFor(() => expect(result.current.ferme).toBe(true))
  })

  it("la signature d'un autre chantier n'ouvre rien", async () => {
    const { result } = renderHook(() => usePhotoSecurite(7))
    await poser([signature({ payload: { intervention: 8 } })])
    await waitFor(() => expect(result.current.motif).toBe('Photo possible une fois la sécurité signée.'))
  })

  it('« Fin de journée » ne dit pas « non signée » une signature gardée', async () => {
    const { result } = renderHook(() => useSecuriteDuJour({ id: 7, client_nom: 'Villa A' }))
    await waitFor(() => expect(result.current.alerte).toContain('Villa A'))
    await poser([signature()])
    await waitFor(() => expect(result.current.alerte).toBe(''))
  })
})

describe('« Tout est chargé » gardé sur le téléphone', () => {
  const stop = { id: 7, statut: 'a_preparer', preparation_confirmee: false }
  const op = { client_op_id: 'c-1', op_type: FIELD_OPS.CONFIRMER_CHARGE, payload: { intervention: 7 } }
  it("vaut confirmation pour l'arrêt affiché, sauf refus du serveur ou clé non servie", () => {
    expect(arretAvecSaisies(stop, { ops: [op], photos: [] }).preparation_confirmee).toBe(true)
    expect(arretAvecSaisies(stop, { ops: [{ ...op, serverError: 'non' }], photos: [] }).preparation_confirmee).toBe(false)
    expect(arretAvecSaisies({ id: 7 }, { ops: [op], photos: [] })).not.toHaveProperty('preparation_confirmee')
  })
})
