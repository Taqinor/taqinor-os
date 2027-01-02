import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { PREFIXE_DETAILS, lireDetail, rafraichirDetails, retenirDetail } from './cacheDetails'

const api = vi.hoisted(() => ({ lireDetailsHorsLigne: vi.fn() }))
vi.mock('../../../api/tachesApi', () => api)

/* PT-19 — les notes et check-lists gardées avec la journée, par compte et société. */
const T = (texte) => new Date(texte)
const LU = exempleContrat('taches', 'hors_ligne')

describe('PT-19 — cacheDetails', () => {
  beforeEach(() => { localStorage.clear(); api.lireDetailsHorsLigne.mockResolvedValue({ data: LU }) })
  afterEach(() => vi.clearAllMocks())

  it('garde la journée lue, avec l\'heure de lecture ; rien pour un autre compte ni une autre société', async () => {
    await rafraichirDetails(7, 1, T('2026-11-17T09:12:00Z'))
    expect(lireDetail(7, 1, 12)).toEqual({
      notes: 'Code du portail : demander au gardien', points: [{ id: 5, libelle: 'Harnais', fait: false }], jour: '2026-11-17', heure: '09:12',
    })
    expect(lireDetail(8, 1, 12)).toBeNull()
    expect(lireDetail(7, 2, 12)).toBeNull()
    expect(lireDetail(null, 1, 12)).toBeNull()
  })

  it('ne relit qu\'au bout de cinq minutes ; un échec garde ce qu\'on avait', async () => {
    await rafraichirDetails(7, 1, T('2026-11-17T09:00:00Z'))
    await rafraichirDetails(7, 1, T('2026-11-17T09:04:00Z'))
    expect(api.lireDetailsHorsLigne).toHaveBeenCalledTimes(1)
    api.lireDetailsHorsLigne.mockRejectedValueOnce(new Error('réseau'))
    await rafraichirDetails(7, 1, T('2026-11-17T09:06:00Z'))
    expect(api.lireDetailsHorsLigne).toHaveBeenCalledTimes(2)
    expect(lireDetail(7, 1, 12).notes).toMatch(/portail/)
  })

  it('une tâche sortie de la liste du jour n\'y reste pas', async () => {
    await rafraichirDetails(7, 1, T('2026-11-17T09:00:00Z'))
    api.lireDetailsHorsLigne.mockResolvedValue({ data: { jour: '2026-11-17', taches: [] } })
    await rafraichirDetails(7, 1, T('2026-11-17T10:00:00Z'))
    expect(lireDetail(7, 1, 12)).toBeNull()
  })

  it('la fiche écrite après la lecture du jour l\'emporte ; les plus anciennes fiches partent au-delà de 50', async () => {
    await rafraichirDetails(7, 1, T('2026-11-17T09:00:00Z'))
    retenirDetail(7, 1, { id: 12, notes: 'Code : 4512', elements_checklist: [] }, T('2026-11-17T09:01:00Z'))
    expect(lireDetail(7, 1, 12)).toMatchObject({ notes: 'Code : 4512', points: [] })
    for (let i = 100; i < 150; i += 1) retenirDetail(7, 1, { id: i, notes: `n${i}`, elements_checklist: [] }, T(`2026-11-17T10:${String(i - 100).padStart(2, '0')}:00Z`))
    expect(lireDetail(7, 1, 149).notes).toBe('n149')
    expect(lireDetail(7, 1, 12).notes).toMatch(/portail/) // la fiche est partie, la journée reste
  })

  it('un simple aperçu de ligne (sans check-list) n\'écrase rien ; tout part à la déconnexion', async () => {
    await rafraichirDetails(7, 1, T('2026-11-17T09:00:00Z'))
    retenirDetail(7, 1, { id: 12, titre: 'x' })
    expect(lireDetail(7, 1, 12).notes).toMatch(/portail/)
    window.dispatchEvent(new Event('taqinor:auth-logout'))
    expect(Object.keys(localStorage).filter((c) => c.startsWith(PREFIXE_DETAILS))).toEqual([])
  })
})
