// Nouveau fichier car : le socle du tour 3 (envoi en cours, choix gardé, vignettes) sert plusieurs écrans.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ choisirPhotosClient: vi.fn(), ajouterPhoto: vi.fn(), noterMuet: vi.fn() }))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import { ATTENTES_REESSAI, planifierReessai, binaryOutbox, choixPhotosEnFile, FIELD_OPS, fieldOutbox, filerChoixPhotos, filerMot, laisserMot, oublierChoixPhotos, queuePhoto, remettreRefus, withOfflineFallback } from './fieldOutbox'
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
    reseau.mockReturnValue(true) // hors ligne, l'appel n'est même pas tenté
    render(<Temoin />)
    let repondre
    let envoi
    act(() => { envoi = withOfflineFallback(() => new Promise((ok) => { repondre = ok }), FIELD_OPS.RETOUR, { intervention: 4 }) })
    expect(await screen.findByText('1 en cours, 0 saisies, 0 photos')).toBeTruthy()
    await act(async () => { repondre({ data: {} }); await envoi })
    expect(screen.getByText('0 en cours, 0 saisies, 0 photos')).toBeTruthy()
  })

  it('tour 6 — une écriture refusée reste en échec avec sa version lue ; un nouvel essai sur la même cible la remplace', async () => {
    reseau.mockReturnValue(true)
    const refus = { cible: 'conso:4:5', libelle: 'Câble' }
    const refuser = () => Promise.reject({ response: { status: 500, data: { detail: 'Refusé.' } } })
    const tenter = (appel) => withOfflineFallback(appel, FIELD_OPS.CONSOMMATION_LIGNE, { ligne: 5 }, { refus, baseUpdatedAt: '2026-12-01T08:00:00Z' })
    await expect(tenter(refuser)).rejects.toBeTruthy()
    await expect(tenter(refuser)).rejects.toBeTruthy()
    expect(await fieldOutbox.pending()).toEqual([expect.objectContaining({
      libelle: 'Câble', serverError: 'Refusé.', base_updated_at: '2026-12-01T08:00:00Z' })])
    await remettreRefus()
    expect((await fieldOutbox.pending())[0].serverError).toBeFalsy()
    await fieldOutbox.clear()
    await expect(tenter(refuser)).rejects.toBeTruthy()
    await tenter(() => Promise.resolve({ data: {} }))
    expect(await fieldOutbox.pending()).toEqual([])
  })

  it('tour 8 — un envoi refusé par une panne repart seul, espacé ; un vrai refus attend le geste', async () => {
    reseau.mockReturnValue(true)
    vi.useFakeTimers()
    try {
      const refuser = (status) => Promise.reject({ response: { status, data: { detail: 'Refusé.' } } })
      api.noterMuet.mockImplementation(() => refuser(500))
      await filerMot({ intervention: 4, chantier: 12, corps: 'x', cle: 'c1' })
      await binaryOutbox.flush()
      const planifier = async () => planifierReessai(await fieldOutbox.pending(), await binaryOutbox.pending())
      await planifier()
      expect(api.noterMuet).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(ATTENTES_REESSAI[0] * 1000)
      expect(api.noterMuet).toHaveBeenCalledTimes(2)
      api.noterMuet.mockImplementation(() => refuser(400))
      await planifier()
      await vi.advanceTimersByTimeAsync(ATTENTES_REESSAI[0] * 1000)
      expect(api.noterMuet).toHaveBeenCalledTimes(2) // le second essai attend plus longtemps
      await vi.advanceTimersByTimeAsync(ATTENTES_REESSAI[1] * 1000)
      expect(api.noterMuet).toHaveBeenCalledTimes(3)
      await planifier()
      await vi.advanceTimersByTimeAsync(3600 * 1000)
      expect(api.noterMuet).toHaveBeenCalledTimes(3)
      expect((await binaryOutbox.pending())[0].serverError).toBe('Refusé.')
    } finally { vi.useRealTimers() }
  })

  it('tour 6 — hors ligne, l’appel n’est pas tenté : la saisie va droit dans la file', async () => {
    const appel = vi.fn()
    expect(await withOfflineFallback(appel, FIELD_OPS.RETOUR, { intervention: 4 })).toMatchObject({ queued: true })
    expect(appel).not.toHaveBeenCalled()
    expect(await fieldOutbox.count()).toBe(1)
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
