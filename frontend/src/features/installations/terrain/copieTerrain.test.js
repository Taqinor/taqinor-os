import { afterEach, describe, it, expect, vi } from 'vitest'
import { readCache } from '../../offlinesync/readCache'
import installationsApi from '../../../api/installationsApi'
import { lireAvecCopie, lireSeries, lireSeriesAttendues } from './copieTerrain'

afterEach(() => vi.restoreAllMocks())
const copie = (valeur) => {
  vi.spyOn(readCache, 'get').mockResolvedValue(valeur)
  return vi.spyOn(readCache, 'put').mockResolvedValue(undefined)
}
describe('copieTerrain — la dernière copie gardée, jamais un écran vidé (verdict du tour 2)', () => {
  it('avec réseau : rend la réponse et la garde', async () => {
    const put = copie(null)
    expect(await lireAvecCopie('photos', '4', async () => ({ data: { a: 1 } }))).toEqual({ data: { a: 1 }, copieDu: null })
    expect(put).toHaveBeenCalledWith('photos', '4', { a: 1 })
  })
  it('sans réseau : rend la copie et son heure', async () => {
    copie({ data: { a: 1 }, cachedAt: 99 })
    expect(await lireAvecCopie('photos', '4', () => Promise.reject(new Error('Network Error')))).toEqual({ data: { a: 1 }, copieDu: 99 })
  })
  it('sans réseau ni copie : rejette (l’écran le dit)', async () => {
    copie(null)
    await expect(lireAvecCopie('photos', '4', () => Promise.reject(new Error('Network Error')))).rejects.toThrow('Network Error')
  })
  it.each([401, 403, 404])('refus %i du serveur : jamais couvert par une copie', async (status) => {
    copie({ data: { a: 1 }, cachedAt: 99 })
    const refus = Object.assign(new Error('refus'), { response: { status } })
    await expect(lireAvecCopie('photos', '4', () => Promise.reject(refus))).rejects.toBe(refus)
  })
  it('numéros relevés et attendus : une seule fiche gardée, aucune partie n’efface l’autre', async () => {
    let fiche = null
    vi.spyOn(readCache, 'get').mockImplementation(async () => (fiche ? { data: fiche, cachedAt: 99 } : null))
    vi.spyOn(readCache, 'put').mockImplementation(async (_type, _id, data) => { fiche = data })
    const lignes = vi.spyOn(installationsApi, 'getSerials').mockResolvedValue({ data: [{ id: 1 }] })
    const attendus = vi.spyOn(installationsApi, 'getSerialsAttendus').mockResolvedValue({ data: { produits: [] } })
    await Promise.all([lireSeries('4'), lireSeriesAttendues('4')])
    await vi.waitFor(() => expect(fiche).toEqual({ lignes: [{ id: 1 }], attendus: { produits: [] } }))
    lignes.mockRejectedValue(new Error('Network Error')); attendus.mockRejectedValue(new Error('Network Error'))
    expect(await lireSeries('4')).toEqual({ data: [{ id: 1 }], copieDu: 99 })
    expect(await lireSeriesAttendues('4')).toEqual({ data: { produits: [] }, copieDu: 99 })
  })
})
