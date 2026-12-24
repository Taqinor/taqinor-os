// Nouveau fichier car : le socle du tour 3 (envoi en cours, choix gardé, vignettes) sert plusieurs écrans.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ choisirPhotosClient: vi.fn(), ajouterPhoto: vi.fn(), noterMuet: vi.fn() }))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import { binaryOutbox, choixPhotosEnFile, FIELD_OPS, fieldOutbox, filerChoixPhotos, filerMot, laisserMot, oublierChoixPhotos, queuePhoto, withOfflineFallback } from './fieldOutbox'
import { useFieldOutbox } from './useFieldOutbox'
import { garderVignette, lireVignette, VIGNETTES_MAX } from '../terrain/vignettes'
import { readCache } from '../../offlinesync/readCache'

function Temoin() {
  const { enCours, pending, pendingPhotos } = useFieldOutbox()
  return <p>{`${enCours} en cours, ${pending} saisies, ${pendingPhotos} photos`}</p>
}
const reseau = vi.spyOn(window.navigator, 'onLine', 'get')

beforeEach(() => { reseau.mockReturnValue(false); vi.clearAllMocks() })
afterEach(() => Promise.all([binaryOutbox.clear(), fieldOutbox.clear(), readCache.vider()]))

describe('socle du tour 3', () => {
  it('un envoi en ligne sans réponse est compté, puis ne l’est plus', async () => {
    render(<Temoin />)
    let repondre
    let envoi
    act(() => { envoi = withOfflineFallback(() => new Promise((ok) => { repondre = ok }), FIELD_OPS.RETOUR, { intervention: 4 }) })
    expect(await screen.findByText('1 en cours, 0 saisies, 0 photos')).toBeTruthy()
    await act(async () => { repondre({ data: {} }); await envoi })
    expect(screen.getByText('0 en cours, 0 saisies, 0 photos')).toBeTruthy()
  })

  it('le choix des photos attend en file : seul le dernier, compté comme une saisie, rejoué par l’endpoint existant', async () => {
    render(<Temoin />)
    await act(async () => { await filerChoixPhotos(4, [1, 2]); await filerChoixPhotos(4, [2, 3, 1]); await filerChoixPhotos(5, [9]) })
    expect(await choixPhotosEnFile(4)).toEqual([2, 3, 1])
    expect(await screen.findByText('0 en cours, 2 saisies, 0 photos')).toBeTruthy()
    api.choisirPhotosClient.mockResolvedValue({ data: {} })
    await act(() => binaryOutbox.flush())
    expect(api.choisirPhotosClient.mock.calls).toEqual([[4, [2, 3, 1]], [5, [9]]])
    expect(await choixPhotosEnFile(4)).toBeNull()
  })

  it('une lecture lente de la file n’efface pas un compte plus récent', async () => {
    let lente
    const lire = vi.spyOn(binaryOutbox, 'pending').mockImplementationOnce(() => new Promise((ok) => { lente = ok }))
    render(<Temoin />)
    await waitFor(() => expect(lente).toBeTypeOf('function'))
    await act(() => queuePhoto(new Blob(['jpg']), { intervention: 4, slot: 'rails' }))
    expect(await screen.findByText('0 en cours, 0 saisies, 1 photos')).toBeTruthy()
    await act(async () => { lente([]) })
    expect(screen.getByText('0 en cours, 0 saisies, 1 photos')).toBeTruthy()
    lire.mockRestore()
  })

  it('un choix reçu en ligne efface celui qui attendait', async () => {
    await filerChoixPhotos(4, [1])
    await oublierChoixPhotos(4)
    expect(await binaryOutbox.count()).toBe(0)
  })

  describe('le mot pour demain (tour 4)', () => {
    const mot = { intervention: 4, chantier: 12, corps: 'Un mot pour demain : Rangée nord', cle: 'cle-du-mot' }
    it('compté comme une saisie, il part seul au rejeu', async () => {
      render(<Temoin />)
      await act(() => filerMot(mot))
      expect(await screen.findByText('0 en cours, 1 saisies, 0 photos')).toBeTruthy()
      api.noterMuet.mockResolvedValue({ data: {} })
      await act(() => binaryOutbox.flush())
      expect(api.noterMuet.mock.calls).toEqual([[12, mot.corps, 'cle-du-mot']])
      expect(await binaryOutbox.count()).toBe(0)
    })
    it('un mot avec un montant, réponse perdue : renvoyé avec la même clé, écrit une seule fois, sans relire le journal', async () => {
      const corps = 'Un mot pour demain : retenue de 900 DH'
      // Le serveur : une note par clé, relue masquée ; sa première réponse se perd.
      const journal = new Map()
      api.noterMuet.mockImplementation(async (id, body, cle) => {
        const connue = journal.has(cle)
        journal.set(cle, body)
        if (!connue) throw new Error('Network Error')
        return { data: { body: '[montant réservé au bureau]' } }
      })
      const envoi = { ...mot, corps }
      await laisserMot(envoi).catch(() => filerMot(envoi))
      await binaryOutbox.flush()
      expect(api.noterMuet).toHaveBeenCalledTimes(2)
      expect([...journal]).toEqual([['cle-du-mot', corps]])
      expect(await binaryOutbox.count()).toBe(0)
      await binaryOutbox.flush()
      expect(api.noterMuet).toHaveBeenCalledTimes(2)
    })
    it('toujours sans réseau : il attend encore', async () => {
      await filerMot(mot)
      api.noterMuet.mockRejectedValue(new Error('Network Error'))
      await binaryOutbox.flush()
      expect(await binaryOutbox.count()).toBe(1)
    })
  })

  it('les vignettes : relues sans la requête, bornées, la plus ancienne sort', async () => {
    for (let i = 0; i <= VIGNETTES_MAX; i += 1) await garderVignette(`/photos/${i}/?v=1`, `data:${i}`)
    expect(await lireVignette('/photos/3/?v=2')).toBe('data:3')
    expect(await lireVignette('/photos/0/')).toBeNull()
  })
})
