import { describe, it, expect, vi, afterEach } from 'vitest'
import { INTERVALLE_ETAT_MS, attendreLeDocument } from './telechargement'

/* ACAL2174 — la route répond par un état : 202 « en cours » s'interroge jusqu'au
   fichier (200) ou au refus (rejet axios), seul cas où l'écran offre « Relancer ». */

const EN_COURS = { status: 202, data: new Blob(['{"etat":"en_cours"}']) }
const PRET = { status: 200, data: new Blob(['%PDF']) }

describe('attendreLeDocument', () => {
  afterEach(() => { vi.useRealTimers() })

  it('en cours puis prêt : la même demande est répétée, le fichier est rendu', async () => {
    vi.useFakeTimers()
    const demander = vi.fn()
      .mockResolvedValueOnce(EN_COURS).mockResolvedValueOnce(EN_COURS).mockResolvedValueOnce(PRET)
    const issue = attendreLeDocument(demander)
    await vi.advanceTimersByTimeAsync(0)
    expect(demander).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2 * INTERVALLE_ETAT_MS)
    await expect(issue).resolves.toBe(PRET)
    expect(demander).toHaveBeenCalledTimes(3)
  })

  it('en cours puis échec : le refus du serveur remonte, plus aucune demande', async () => {
    vi.useFakeTimers()
    const refus = { response: { status: 409, data: { resultat: 'Motif.' } } }
    const demander = vi.fn().mockResolvedValueOnce(EN_COURS).mockRejectedValueOnce(refus)
    const issue = expect(attendreLeDocument(demander)).rejects.toBe(refus)
    await vi.advanceTimersByTimeAsync(10 * INTERVALLE_ETAT_MS)
    await issue
    expect(demander).toHaveBeenCalledTimes(2)
  })

  it('une coupure pendant l’attente ne vaut pas un échec ; des coupures répétées, si', async () => {
    vi.useFakeTimers()
    const coupure = { code: 'ERR_NETWORK' }
    const reprise = vi.fn()
      .mockResolvedValueOnce(EN_COURS).mockRejectedValueOnce(coupure).mockResolvedValueOnce(PRET)
    const issue = attendreLeDocument(reprise)
    await vi.advanceTimersByTimeAsync(3 * INTERVALLE_ETAT_MS)
    await expect(issue).resolves.toBe(PRET)

    const coupe = vi.fn().mockResolvedValueOnce(EN_COURS).mockRejectedValue(coupure)
    const perdu = expect(attendreLeDocument(coupe)).rejects.toBe(coupure)
    await vi.advanceTimersByTimeAsync(10 * INTERVALLE_ETAT_MS)
    await perdu
    expect(coupe).toHaveBeenCalledTimes(4)

    // Avant tout « en cours », une coupure remonte aussitôt (comportement d'avant).
    const mort = vi.fn().mockRejectedValue(coupure)
    await expect(attendreLeDocument(mort)).rejects.toBe(coupure)
    expect(mort).toHaveBeenCalledTimes(1)
  })

  it('l’écran quitté : l’interrogation s’arrête et rien n’est livré', async () => {
    vi.useFakeTimers()
    const demander = vi.fn().mockResolvedValue(EN_COURS)
    let parti = false
    const issue = attendreLeDocument(demander, { abandon: () => parti })
    await vi.advanceTimersByTimeAsync(INTERVALLE_ETAT_MS)
    parti = true
    await vi.advanceTimersByTimeAsync(10 * INTERVALLE_ETAT_MS)
    await expect(issue).resolves.toBeNull()
    expect(demander).toHaveBeenCalledTimes(2)
  })
})
