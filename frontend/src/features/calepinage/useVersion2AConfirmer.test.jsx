import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import useVersion2AConfirmer, { MESSAGE_VERSION_NON_CONFIRMEE } from './useVersion2AConfirmer'

/* Lot 69 (A3) — « Créer la version 2 » dont la réponse ne revient pas (délai dépassé) : l'écran RELIT l'aperçu servi
   avant de proposer de réessayer ; si la version existe, il la montre (référence), sinon il dit de patienter. */
const apercuResync = vi.fn()
const syncDevis = vi.fn()
vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: { apercuResync: (...a) => apercuResync(...a), syncDevis: (...a) => syncDevis(...a) } },
}))

const contrat = (cle) => structuredClone(exempleContrat('calepinage', 'calepinage_apercu_resync', cle))
const annonce409 = () => {
  const apercu = contrat('exemple')
  return { response: { status: 409, data: { detail: apercu.version_creee.message, code: 'version_a_confirmer',
    version_annoncee: apercu.version_creee } } }
}
const delaiDepasse = () => Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })

async function hookAnnonce(onCreee) {
  apercuResync.mockResolvedValueOnce({ data: contrat('exemple') })
  const vue = renderHook(() => useVersion2AConfirmer({ calepinageId: 7, onCreee }))
  await act(async () => { await vue.result.current.annoncer(annonce409(), {}) })
  return vue
}

describe('useVersion2AConfirmer — délai dépassé à la création de la version 2', () => {
  beforeEach(() => { apercuResync.mockReset(); syncDevis.mockReset(); vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('relit l’aperçu : la version créée est montrée avec sa référence, sans proposer de réessayer', async () => {
    const onCreee = vi.fn()
    const { result } = await hookAnnonce(onCreee)
    expect(result.current.etat.apercu.jeton).toBe(contrat('exemple').jeton)
    syncDevis.mockRejectedValueOnce(delaiDepasse())
    // Relu après le délai : le calepinage suit désormais un brouillon d'une autre référence que le devis envoyé.
    apercuResync.mockResolvedValueOnce({ data: { ...contrat('exemple_inchange'), reference: 'DEV-202611-0002' } })
    await act(async () => { await result.current.confirmer() })
    expect(syncDevis).toHaveBeenCalledTimes(1)
    expect(result.current.etat.refus).toBeNull()
    expect(result.current.etat.creee.reference).toBe('DEV-202611-0002')
    expect(result.current.etat.creee.message).toContain('DEV-202611-0002')
    expect(onCreee).toHaveBeenCalledTimes(1)
  })

  it('relit l’aperçu : version absente après les relectures ⇒ message de patienter, aucune version affirmée', async () => {
    const { result } = await hookAnnonce()
    syncDevis.mockRejectedValueOnce(delaiDepasse())
    apercuResync.mockResolvedValue({ data: contrat('exemple') }) // le devis envoyé est toujours celui du calepinage
    await act(async () => {
      const envoi = result.current.confirmer()
      await vi.runAllTimersAsync()
      await envoi
    })
    expect(apercuResync).toHaveBeenCalledTimes(1 + 3)
    expect(result.current.etat.creee).toBeUndefined()
    expect(result.current.etat.refus).toBe(MESSAGE_VERSION_NON_CONFIRMEE)
  })

  it('version2-fin — calepinage occupé : la phrase du serveur, l’aperçu gardé, « Créer la version 2 » réessaie', async () => {
    const onCreee = vi.fn()
    const { result } = await hookAnnonce(onCreee)
    const detail = 'Une simulation est en cours sur ce calepinage : rien n’a été écrit. Réessayez dans un instant.'
    syncDevis.mockRejectedValueOnce({ response: { status: 409, data: { detail, code: 'calepinage_occupe' } } })
    await act(async () => { await result.current.confirmer() })
    expect(result.current.etat.refus).toBe(detail)
    expect(result.current.etat.reessayer).toBe(true)
    expect(result.current.etat.apercu.jeton).toBe(contrat('exemple').jeton) // rien n'a été écrit : l'aperçu reste
    expect(apercuResync).toHaveBeenCalledTimes(1) // aucune relecture : le serveur a répondu
    syncDevis.mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication', 'sync_devis') })
    await act(async () => { await result.current.confirmer() })
    expect(syncDevis).toHaveBeenCalledTimes(2)
    expect(syncDevis.mock.calls[1][1]).toMatchObject({ apercu_confirme: true, jeton_apercu: contrat('exemple').jeton })
    expect(result.current.etat.refus).toBeNull()
    expect(onCreee).toHaveBeenCalledTimes(1)
  })
})
