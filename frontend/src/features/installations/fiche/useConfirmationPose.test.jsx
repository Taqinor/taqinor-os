// Nouveau fichier car : le crochet n'avait aucun test à lui
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ getConfirmationDatePose: vi.fn(), confirmerDatePose: vi.fn() }))
vi.mock('../../../api/installationsApi', () => ({ default: api }))
vi.mock('../../../ui/confirm', () => ({ useConfirmDialog: () => ({ confirm: vi.fn() }) }))

import { reponseContrat } from '../../../test/fixtures/contractSamples'
import useConfirmationPose from './useConfirmationPose'

const REPONSE = reponseContrat('installations', 'chantier_confirmation_date_pose', 'exemple_a_confirmer')
const monter = (actif) => renderHook((props) => useConfirmationPose({ id: 12, jourPose: '2026-12-23', ...props }),
  { initialProps: { actif } })

beforeEach(() => {
  vi.resetAllMocks()
  api.getConfirmationDatePose.mockResolvedValue(REPONSE)
})

describe('useConfirmationPose — option actif', () => {
  it('par défaut : la confirmation est lue', async () => {
    const { result } = monter(undefined)
    await waitFor(() => expect(result.current.confirmation).toEqual(REPONSE.data))
    expect(api.getConfirmationDatePose).toHaveBeenCalledWith(12)
  })

  it('faux : aucune lecture ; vrai : lecture ; retour à faux : état effacé', async () => {
    const { result, rerender } = monter(false)
    await act(async () => {})
    expect(api.getConfirmationDatePose).not.toHaveBeenCalled()
    expect(result.current.confirmation).toBeNull()
    rerender({ actif: true })
    await waitFor(() => expect(result.current.confirmation).toEqual(REPONSE.data))
    rerender({ actif: false })
    expect(result.current.confirmation).toBeNull()
    expect(api.getConfirmationDatePose).toHaveBeenCalledTimes(1)
  })
})
