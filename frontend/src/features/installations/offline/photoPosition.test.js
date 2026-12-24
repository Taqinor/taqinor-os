import { afterEach, describe, it, expect, vi } from 'vitest'
import installationsApi from '../../../api/installationsApi'
import { binaryOutbox, queuePhoto } from './fieldOutbox'

afterEach(() => vi.restoreAllMocks())
describe('photo prise sans réseau (verdict du tour 2)', () => {
  it('la position de la prise est mise en file avec la photo', async () => {
    const enqueue = vi.spyOn(binaryOutbox, 'enqueue').mockResolvedValue('op')
    const geo = { lat: 33.68, lng: -7.38 }
    await queuePhoto(new File(['x'], 'p.jpg'), { intervention: '4', slot: 'toiture_avant', geo })
    expect(enqueue.mock.calls[0][1]).toEqual({ intervention: '4', slot: 'toiture_avant', geo })
  })
  it('au retour du réseau, la photo part avec cette position', async () => {
    const envoi = vi.spyOn(installationsApi, 'ajouterPhotoMuet').mockResolvedValue({ data: {} })
    const geo = { lat: 33.68, lng: -7.38 }
    await queuePhoto(new File(['x'], 'p.jpg'), { intervention: '4', slot: 'toiture_avant', geo })
    await binaryOutbox.flush()
    expect(envoi).toHaveBeenCalledWith('4', expect.any(File), 'toiture_avant', undefined, geo)
  })
})
