// Ce que le téléphone garde et renvoie (file, photos, vignettes, copies de lecture), pour tous les écrans de chantier.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ choisirPhotosClient: vi.fn(), ajouterPhoto: vi.fn(), noterMuet: vi.fn(), ajouterPhotoMuet: vi.fn(), getSerials: vi.fn(), getSerialsAttendus: vi.fn() }))
vi.mock('../../../api/installationsApi', () => ({ default: api }))

import { ATTENTES_REESSAI, planifierReessai, binaryOutbox, choixPhotosEnFile, FIELD_OPS, fieldOutbox, filerChoixPhotos, filerMot, laisserMot, oublierChoixPhotos, queuePhoto, remettreRefus, withOfflineFallback } from './fieldOutbox'
import { useFieldOutbox } from './useFieldOutbox'
import { garderVignette, lireVignette, VIGNETTES_MAX } from '../terrain/vignettes'
import { lireAvecCopie, lireSeries, lireSeriesAttendues } from '../terrain/copieTerrain'
import { readCache } from '../../offlinesync/readCache'
import http from '../../../api/axios'
import { APRES_ECRITURE_MS, ATTENTE_MS, ATTENTE_MUET_MS, copieDeTournee, noterEcritureAcceptee, surTourneeTardive, tourneeRapide } from '../../offlinesync/lectureRapide'

function Temoin() {
  const { enCours, pending, pendingPhotos } = useFieldOutbox()
  return <p>{`${enCours} en cours, ${pending} saisies, ${pendingPhotos} photos`}</p>
}
const reseau = vi.spyOn(window.navigator, 'onLine', 'get')

beforeEach(() => { reseau.mockReturnValue(false); vi.clearAllMocks() })
afterEach(() => Promise.all([binaryOutbox.clear(), fieldOutbox.clear(), readCache.vider()]))

describe('file du téléphone — envois en cours, choix gardés, renvois', () => {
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

const espions = []
const espionner = (objet, nom) => { const e = vi.spyOn(objet, nom); espions.push(e); return e }
afterEach(() => { espions.splice(0).forEach((e) => e.mockRestore()) })

describe('photo prise sans réseau', () => {
  it('la position de la prise est mise en file avec la photo', async () => {
    const enqueue = espionner(binaryOutbox, 'enqueue').mockResolvedValue('op')
    const geo = { lat: 33.68, lng: -7.38 }
    await queuePhoto(new File(['x'], 'p.jpg'), { intervention: '4', slot: 'toiture_avant', geo })
    expect(enqueue.mock.calls[0][1]).toEqual({ intervention: '4', slot: 'toiture_avant', geo })
  })
  it('au retour du réseau, la photo part avec cette position', async () => {
    const envoi = api.ajouterPhotoMuet.mockResolvedValue({ data: {} })
    const geo = { lat: 33.68, lng: -7.38 }
    await queuePhoto(new File(['x'], 'p.jpg'), { intervention: '4', slot: 'toiture_avant', geo })
    await binaryOutbox.flush()
    expect(envoi).toHaveBeenCalledWith('4', expect.any(File), 'toiture_avant', undefined, geo)
  })
})

const copie = (valeur) => {
  espionner(readCache, 'get').mockResolvedValue(valeur)
  return espionner(readCache, 'put').mockResolvedValue(undefined)
}
describe('copieTerrain — la dernière copie gardée, jamais un écran vidé', () => {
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
    espionner(readCache, 'get').mockImplementation(async () => (fiche ? { data: fiche, cachedAt: 99 } : null))
    espionner(readCache, 'put').mockImplementation(async (_type, _id, data) => { fiche = data })
    const lignes = api.getSerials.mockResolvedValue({ data: [{ id: 1 }] })
    const attendus = api.getSerialsAttendus.mockResolvedValue({ data: { produits: [] } })
    await Promise.all([lireSeries('4'), lireSeriesAttendues('4')])
    await vi.waitFor(() => expect(fiche).toEqual({ lignes: [{ id: 1 }], attendus: { produits: [] } }))
    lignes.mockRejectedValue(new Error('Network Error')); attendus.mockRejectedValue(new Error('Network Error'))
    expect(await lireSeries('4')).toEqual({ data: [{ id: 1 }], copieDu: 99 })
    expect(await lireSeriesAttendues('4')).toEqual({ data: { produits: [] }, copieDu: 99 })
  })
})

describe('réseau muet — la copie d’abord, la réponse ensuite', () => {
  const JOUR = '2026-03-10'
  const pendante = () => { let ok; let ko; const p = new Promise((a, b) => { ok = a; ko = b }); return { p, ok, ko } }
  const suivre = (promesse) => { const vu = { etat: 'attend' }; promesse.then((r) => { vu.etat = r }, (e) => { vu.etat = e.code ?? e.message }); return vu }
  const avancer = (ms) => vi.advanceTimersByTimeAsync(ms)
  beforeEach(async () => {
    await readCache.vider()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('avec une copie : la main est rendue vite, puis la réponse tardive sert sans nouvelle requête', async () => {
    await readCache.put('tournee', JOUR, [{ id: 1 }])
    const premiere = pendante()
    const appel = vi.fn(() => premiere.p)
    const vu = suivre(tourneeRapide(JOUR, appel))
    await avancer(ATTENTE_MS - 1)
    expect(vu.etat).toBe('attend')
    await avancer(1)
    expect(vu.etat).toBe('REPLI_COPIE')
    // Le réseau est connu muet : la lecture suivante attend encore moins.
    const seconde = pendante()
    const vu2 = suivre(tourneeRapide(JOUR, () => seconde.p))
    await avancer(ATTENTE_MUET_MS)
    expect(vu2.etat).toBe('REPLI_COPIE')
    let relue
    const cesser = surTourneeTardive(() => { relue = tourneeRapide(JOUR, appel) })
    premiere.ok({ data: { stops: [{ id: 2 }] } })
    await avancer(0)
    // Une lecture plus récente est partie, sans réponse : celle-ci remplace déjà la copie, la suivante la remplacera.
    expect((await relue).data.stops).toEqual([{ id: 2 }])
    expect(copieDeTournee.lire()).toBeNull()
    const reponse = { data: { stops: [{ id: 3 }] } }
    seconde.ok(reponse)
    await avancer(0)
    expect(await relue).toBe(reponse)
    expect(appel).toHaveBeenCalledTimes(1)
    expect((await readCache.get('tournee', JOUR)).data).toEqual([{ id: 3 }])
    cesser()
  })

  it('relue toutes les 10 s, chaque réponse plus lente que cela : elle s’affiche quand même, jamais après une saisie acceptée', async () => {
    await readCache.put('tournee', JOUR, [{ id: 1 }])
    const lues = [pendante(), pendante(), pendante()]
    const vues = []
    const cesser = surTourneeTardive(() => tourneeRapide(JOUR, vi.fn()).then((r) => vues.push(r.data.stops[0].id)))
    for (const l of lues.slice(0, 2)) { suivre(tourneeRapide(JOUR, () => l.p)); await avancer(10_000) }
    lues[0].ok({ data: { stops: [{ id: 2 }] } })
    await avancer(0)
    expect(vues).toEqual([2])
    // Une saisie est acceptée après le départ de la deuxième ; la troisième, partie ensuite, seule la montre.
    noterEcritureAcceptee()
    await avancer(10_000)
    suivre(tourneeRapide(JOUR, () => lues[2].p))
    await avancer(ATTENTE_MS)
    lues[1].ok({ data: { stops: [{ id: 3 }] } })
    await avancer(0)
    expect(vues).toEqual([2])
    lues[2].ok({ data: { stops: [{ id: 4 }] } })
    await avancer(0)
    expect(vues).toEqual([2, 4])
    cesser()
  })

  it('sans copie, ou juste après une saisie acceptée : la réponse est attendue', async () => {
    const seule = pendante()
    const vu = suivre(tourneeRapide(JOUR, () => seule.p))
    await avancer(10000)
    expect(vu.etat).toBe('attend')
    seule.ko(new Error('Network Error'))
    await avancer(0)
    expect(vu.etat).toBe('Network Error')
    await readCache.put('tournee', JOUR, [{ id: 1 }])
    noterEcritureAcceptee()
    const apres = pendante()
    const vu2 = suivre(tourneeRapide(JOUR, () => apres.p))
    await avancer(10000)
    expect(vu2.etat).toBe('attend')
    apres.ok('fraîche')
    await avancer(APRES_ECRITURE_MS)
    expect(vu2.etat).toBe('fraîche')
  })

  // Défaut attrapé : l'adresse porte déjà « /api/django » quand la réponse arrive, l'écriture n'était jamais notée et
  // un point coché sur « Sur le toit » se décochait quand la relecture tardait.
  it('une écriture acceptée sur le chantier fait attendre la relecture ; celle d’un autre module, non', async () => {
    await readCache.put('tournee', JOUR, [{ id: 1 }])
    const adapter = vi.fn(async (config) => ({ status: 200, statusText: 'OK', data: {}, headers: {}, config }))
    const relireApres = async (adresse) => {
      vi.setSystemTime(Date.now() + 60000) // loin de toute écriture notée avant
      await http.post(adresse, {}, { adapter })
      const relecture = pendante()
      const vu = suivre(tourneeRapide(JOUR, () => relecture.p))
      await avancer(ATTENTE_MS)
      const etat = vu.etat
      relecture.ok({ data: { stops: [{ id: 1 }] } })
      await avancer(0)
      return etat
    }
    expect(await relireApres('/installations/interventions/4/reception/')).toBe('attend')
    expect(await relireApres('/crm/leads/')).toBe('REPLI_COPIE')
    expect(adapter).toHaveBeenCalledTimes(2)
  })
})
