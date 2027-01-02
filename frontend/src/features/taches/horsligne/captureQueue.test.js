import { createElement as h } from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { memoryStore } from '../../../lib/offlineOutbox'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/tachesApi', async (original) => ({
  ...(await original()),
  saisieRapide: vi.fn(),
  terminerTache: vi.fn(),
  planifierTache: vi.fn(),
  modifierPoint: vi.fn(),
}))

const api = await import('../../../api/tachesApi')
const {
  abandonner, brancherRejeu, creerFile, definirCompteFile, enfilerAjout, enfilerCoche, enfilerPhrase, enfilerReport, etatFile,
  garderLaMienne, prendreLAutre, remplacerFile, rejouerFile,
  cocherPoint, cocherTache, brancherChangementDeCompte, titreDeLOp,
} = await import('./captureQueue')
const { default: CoquilleTaches } = await import('../coquille/CoquilleTaches')
const { reinitialiserGestes } = await import('../lib/gestes')
const { derniereSynchro, ecrireJournee, lireJournee, viderCache, viderCacheALaDeconnexion, cleCache } = await import('./cacheJournee')
const { ecrireProjetsCache, lireProjetsCache } = await import('./cacheProjets')

/* TCH100 — la file d'envoi hors ligne : 3 ops (ajouter, cocher, reporter) rejouées après `online` ; l'op d'un autre
   compte est jetée (donnees.md inv. 31) ; un 409 `conflit_version` reste en file et se règle (Garder la mienne /
   Prendre l'autre) ; une coupure en plein rejeu laisse la file intacte ; file et cache sont vidés à la déconnexion. */

const LIGNE = { index: 0, collage: 0, client_id: 'c1:0', titre: 'Appeler Karim', jour_prevu: '2026-11-18' }
const REPORT = { jour_prevu: '2026-11-19', moment: '', heure_debut: null, quelque_jour: false, lock_version: 3 }
const erreurHttp = (status, data) => ({ response: { status, data } })

let file
function enLigne(valeur) {
  Object.defineProperty(window.navigator, 'onLine', { value: valeur, configurable: true })
}

beforeEach(() => {
  file = creerFile({ store: memoryStore() })
  remplacerFile(file)
  definirCompteFile(7, 1)
  enLigne(true)
  api.saisieRapide.mockResolvedValue({ data: {} })
  api.terminerTache.mockResolvedValue({ data: {} })
  api.modifierPoint.mockReset()
  api.modifierPoint.mockResolvedValue({ data: {} })
  api.planifierTache.mockReset()
  api.planifierTache.mockResolvedValue({ data: {} })
  window.localStorage.clear()
})
afterEach(() => { vi.clearAllMocks(); remplacerFile(null); definirCompteFile(null); window.localStorage.clear() })

async function mettreTroisOpsHorsLigne() {
  enLigne(false)
  await enfilerAjout([LIGNE])
  await enfilerCoche(41)
  await enfilerReport(42, REPORT)
  expect(await file.count()).toBe(3)
}

describe('C12 — un report fondu ne perd pas ce que le précédent disait de l\'heure', () => {
  it('heure choisie puis jour seul : l\'heure part avec ; « Plus tard » puis un jour : elle reste effacée', async () => {
    const dernier = async () => (await file.pending()).at(-1).payload.corps
    await enfilerReport(42, { ...REPORT, heure_debut: '10:00' })
    await enfilerReport(42, { jour_prevu: '2026-11-20', moment: '', quelque_jour: false, lock_version: 3 })
    expect((await dernier()).heure_debut).toBe('10:00')
    await enfilerReport(42, { jour_prevu: null, moment: '', quelque_jour: true, lock_version: 3 })
    await enfilerReport(42, { jour_prevu: '2026-11-23', moment: '', quelque_jour: false, lock_version: 3 })
    expect((await dernier()).heure_debut).toBeNull()
  })
})

describe('Fondateur, 02/01/2027 — un point de check-list se coche sans réseau', () => {
  const tache = { id: 41, titre: 'Visite Atlas' }
  const point = { id: 5, libelle: 'Harnais', fait: false }

  it('part UNE fois au retour, avec sa clé ; coché puis décoché : seul le dernier état part', async () => {
    enLigne(false)
    await cocherPoint(tache, point, true, [point, { id: 6, fait: true }])
    await cocherPoint(tache, { ...point, fait: true }, false)
    await cocherPoint(tache, { id: 6, libelle: 'Casque' }, true)
    expect(api.modifierPoint).not.toHaveBeenCalled()
    enLigne(true)
    await rejouerFile(file)
    await rejouerFile(file)
    expect(api.modifierPoint.mock.calls).toEqual([
      [5, { fait: false }, { proprietaire: 7, cle: expect.any(String) }], [6, { fait: true }, { proprietaire: 7, cle: expect.any(String) }]])
    expect(await file.count()).toBe(0)
  })

  it('une coupure garde la coche ET sa clé ; un point retiré ailleurs est dit par son nom', async () => {
    enLigne(false)
    await cocherPoint(tache, point, true)
    enLigne(true)
    api.modifierPoint.mockRejectedValueOnce(new Error('Network Error'))
    await rejouerFile(file)
    expect(await file.count()).toBe(1)
    api.modifierPoint.mockRejectedValueOnce(erreurHttp(404, { detail: 'Introuvable.' }))
    await rejouerFile(file)
    expect(api.modifierPoint.mock.calls[1][2].cle).toBe(api.modifierPoint.mock.calls[0][2].cle)
    expect((await etatFile(file)).refusees.map(titreDeLOp)).toEqual(['Harnais (Visite Atlas)'])
  })

  it('en ligne : tout de suite, sans file ; sans réponse du serveur, dans la file', async () => {
    await cocherPoint(tache, point, true)
    expect(await file.count()).toBe(0)
    api.modifierPoint.mockRejectedValueOnce(new Error('Network Error'))
    expect((await cocherPoint(tache, point, true)).data.enFile).toBe(true)
    expect(await file.count()).toBe(1)
    await rejouerFile(file) // la réponse perdue avait peut-être abouti : même clé, le serveur ne compte qu'une fois
    expect(api.modifierPoint.mock.calls.at(-1)[2].cle).toBe(api.modifierPoint.mock.calls.at(-2)[2].cle)
  })

  it('une coche que le serveur a refusée trois fois ne repasse jamais par-dessus un geste plus récent', async () => {
    const etats = () => api.modifierPoint.mock.calls.map(([, corps]) => corps.fait)
    for (const ensuiteEnLigne of [true, false]) {
      api.modifierPoint.mockReset()
      api.modifierPoint.mockRejectedValue(erreurHttp(503, {}))
      enLigne(false)
      await cocherPoint(tache, point, true)
      enLigne(true)
      for (let i = 0; i < 3; i += 1) await rejouerFile(file)
      api.modifierPoint.mockReset()
      api.modifierPoint.mockResolvedValue({ data: {} })
      enLigne(ensuiteEnLigne)
      await cocherPoint(tache, { ...point, fait: true }, false)
      enLigne(true)
      await rejouerFile(file)
      expect(etats()).toEqual([false])
      expect(await file.count()).toBe(0)
    }
  })

  it('deux gestes sur le même point partent l\'un après l\'autre, même si le premier tarde ou si la file part', async () => {
    const ecrits = []
    let repondre
    const lente = (_id, { fait }) => new Promise((ok, non) => { repondre = { ok: () => { ecrits.push(fait); ok({ data: {} }) }, non } })
    const directe = async (_id, { fait }) => { ecrits.push(fait); return { data: {} } }
    const coupee = async () => { throw new Error('Network Error') }
    const dernier = async () => { api.modifierPoint.mockImplementation(directe); await rejouerFile(file); return [ecrits.at(-1), await file.count()] }
    // 1. la réponse du premier arrive après un second geste resté sans réponse : le second attend toujours
    api.modifierPoint.mockImplementationOnce(lente).mockImplementationOnce(coupee)
    let un = cocherPoint(tache, point, true)
    let deux = cocherPoint(tache, { ...point, fait: true }, false)
    await vi.waitFor(() => expect(repondre).toBeTruthy())
    repondre.ok()
    await Promise.all([un, deux])
    expect(await dernier()).toEqual([false, 0])
    // 2. le premier se perd pendant que le second attend : le second gagne
    repondre = null
    api.modifierPoint.mockReset()
    api.modifierPoint.mockImplementationOnce(lente).mockImplementation(directe)
    un = cocherPoint(tache, point, true)
    deux = cocherPoint(tache, { ...point, fait: true }, false)
    await vi.waitFor(() => expect(repondre).toBeTruthy())
    repondre.non(new Error('Network Error'))
    await Promise.all([un, deux])
    expect(await dernier()).toEqual([false, 0])
    // 3. la file est en train de partir : le geste fait pendant ce temps passe après
    repondre = null
    enLigne(false)
    await cocherPoint(tache, point, true)
    enLigne(true)
    api.modifierPoint.mockReset()
    api.modifierPoint.mockImplementationOnce(lente).mockImplementation(directe)
    const rejeu = rejouerFile(file)
    await vi.waitFor(() => expect(repondre).toBeTruthy())
    deux = cocherPoint(tache, { ...point, fait: true }, false)
    await new Promise((r) => { setTimeout(r, 20) })
    repondre.ok()
    await Promise.all([rejeu, deux])
    expect(await dernier()).toEqual([false, 0])
  })

  it('deux rejeux à la fois, ou un rejeu lancé pendant une coche : le dernier état gagne quand même', async () => {
    for (const ordre of ['rejeux', 'coche']) {
      const ecrits = []
      const portes = []
      enLigne(false)
      await cocherPoint(tache, point, true)
      enLigne(true)
      api.modifierPoint.mockReset()
      api.modifierPoint.mockImplementation((_id, { fait }) => new Promise((ok) => { portes.push(() => { ecrits.push(fait); ok({ data: {} }) }) }))
      const travaux = ordre === 'rejeux'
        ? [rejouerFile(file), rejouerFile(file), cocherPoint(tache, { ...point, fait: true }, false)]
        : [cocherPoint(tache, { ...point, fait: true }, false), rejouerFile(file)]
      let fini = false
      Promise.all(travaux).then(() => { fini = true })
      // les réponses arrivent dans le pire ordre : la dernière demande partie répond la première
      await vi.waitFor(() => { portes.pop()?.(); expect(fini).toBe(true) })
      expect([ordre, ecrits.at(-1), await file.count()]).toEqual([ordre, false, 0])
    }
  })

  it('un vieil état refusé ne repart jamais après le dernier, même parti avec la file', async () => {
    enLigne(false)
    await cocherPoint(tache, point, true)
    enLigne(true)
    api.modifierPoint.mockRejectedValue(erreurHttp(400, { detail: 'non' }))
    await rejouerFile(file) // le vieil état reste marqué
    await enfilerCoche(7, file)
    let ouvrir
    api.terminerTache.mockImplementationOnce(() => new Promise((ok) => { ouvrir = () => ok({ data: {} }) }))
    const ecrits = []
    api.modifierPoint.mockReset()
    api.modifierPoint.mockImplementation(async (_id, { fait }) => { ecrits.push(fait); return { data: {} } })
    const rejeu = rejouerFile(file)
    await vi.waitFor(() => expect(ouvrir).toBeTruthy())
    const coche = cocherPoint(tache, { ...point, fait: true }, false)
    await vi.waitFor(async () => expect(await file.count()).toBe(3))
    ouvrir()
    await Promise.all([rejeu, coche])
    await rejouerFile(file)
    expect([ecrits.at(-1), await file.count()]).toEqual([false, 0])
  })

  it('en ligne : rien n\'est « en attente d\'envoi » pendant la réponse ; stockage refusé, la coche part quand même', async () => {
    let repondre
    api.modifierPoint.mockImplementationOnce(() => new Promise((ok) => { repondre = () => ok({ data: {} }) }))
    const un = cocherPoint(tache, point, true)
    await vi.waitFor(() => expect(repondre).toBeTruthy())
    expect([await file.count(), (await etatFile()).enAttente]).toEqual([1, 0])
    repondre()
    await un
    api.modifierPoint.mockReset()
    api.modifierPoint.mockResolvedValue({ data: {} })
    vi.spyOn(file, 'enqueue').mockRejectedValueOnce(new Error('QuotaExceededError'))
    await cocherPoint(tache, point, true)
    expect(api.modifierPoint).toHaveBeenCalledTimes(1)
  })

  it('gardée sur l\'appareil dès l\'appui, même quand la précédente n\'a pas répondu ; jamais envoyée sous un autre compte', async () => {
    let repondre
    api.modifierPoint.mockImplementationOnce(() => new Promise((ok) => { repondre = () => ok({ data: {} }) }))
    const un = cocherPoint(tache, point, true)
    await vi.waitFor(() => expect(repondre).toBeTruthy())
    enLigne(false)
    await cocherPoint(tache, { ...point, fait: true }, false)
    expect((await file.pending()).at(-1).payload.corps).toEqual({ fait: false })
    enLigne(true)
    const trois = cocherPoint(tache, point, true)
    definirCompteFile(99)
    repondre()
    await Promise.all([un, trois])
    expect(api.modifierPoint).toHaveBeenCalledTimes(1)
  })

  it('un refus en ligne garde la coche qui attendait', async () => {
    enLigne(false)
    await cocherPoint(tache, point, true)
    enLigne(true)
    api.modifierPoint.mockRejectedValueOnce(erreurHttp(503, {}))
    await expect(cocherPoint(tache, { ...point, fait: true }, false)).rejects.toBeTruthy()
    expect((await file.pending()).map((op) => op.payload.corps.fait)).toEqual([true])
  })
})

describe('TCH100 — file d\'envoi : rejeu au retour du réseau', () => {
  it('3 ops mises en file hors ligne sont rejouées dans l\'ordre après `online`, avec le propriétaire attendu', async () => {
    const retirer = brancherRejeu({ f: file })
    await mettreTroisOpsHorsLigne()
    expect(api.saisieRapide).not.toHaveBeenCalled()

    enLigne(true)
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(async () => expect(await file.count()).toBe(0))
    retirer()

    expect(await file.pending()).toEqual([])
    expect(api.saisieRapide).toHaveBeenCalledWith(
      { lignes: [LIGNE], apercu: false },
      { proprietaire: 7, cle: expect.any(String) },
    )
    expect(api.terminerTache).toHaveBeenCalledWith(41, {}, { proprietaire: 7 })
    expect(api.planifierTache).toHaveBeenCalledWith(42, REPORT, { proprietaire: 7, cle: expect.any(String) })
    expect(api.saisieRapide.mock.invocationCallOrder[0]).toBeLessThan(api.terminerTache.mock.invocationCallOrder[0])
    expect(api.terminerTache.mock.invocationCallOrder[0]).toBeLessThan(api.planifierTache.mock.invocationCallOrder[0])
  })

  it('l\'Idempotency-Key du rejeu d\'un ajout est le client_op_id de l\'op (rejeu sans doublon)', async () => {
    const id = await enfilerAjout([LIGNE])
    await rejouerFile(file)
    expect(api.saisieRapide.mock.calls[0][1].cle).toBe(id)
  })

  it('hors ligne ou sans compte, rien n\'est rejoué et la file reste', async () => {
    await enfilerCoche(41)
    enLigne(false)
    expect(await rejouerFile(file)).toBeNull()
    enLigne(true)
    definirCompteFile(null)
    expect(await rejouerFile(file)).toBeNull()
    expect(api.terminerTache).not.toHaveBeenCalled()
    expect(await file.count()).toBe(1)
  })

  it('un report dont la réponse s\'est perdue repart avec la clé de son op (ATCH2)', async () => {
    const opId = await enfilerReport(42, REPORT)
    api.planifierTache.mockRejectedValueOnce(new Error('Network Error'))
    await rejouerFile(file)
    await rejouerFile(file)
    expect(api.planifierTache.mock.calls).toEqual([
      [42, REPORT, { proprietaire: 7, cle: opId }],
      [42, REPORT, { proprietaire: 7, cle: opId }],
    ])
    expect(await file.count()).toBe(0)
  })

  it('une coupure en plein rejeu garde l\'op coupée et les suivantes, sans rien marquer en erreur', async () => {
    await mettreTroisOpsHorsLigne()
    enLigne(true)
    api.planifierTache.mockRejectedValue(new Error('Network Error'))
    await rejouerFile(file)
    // ATCH3 — une op à la fois : l'ajout et la coche sont passés, seul le report reste
    const restantes = await file.pending()
    expect(restantes.map((op) => op.op_type)).toEqual(['reporter'])
    expect(restantes.some((op) => op.serverError)).toBe(false)
    // le réseau revient : le rejeu aboutit, sans rien renvoyer de ce qui est passé
    api.planifierTache.mockResolvedValue({ data: {} })
    await rejouerFile(file)
    expect(await file.count()).toBe(0)
    expect(api.saisieRapide).toHaveBeenCalledTimes(1)
    expect(api.terminerTache).toHaveBeenCalledTimes(1)
  })

  it('un 503 répété sur t12 ne renvoie ni ne marque t11 déjà appliquée', async () => {
    api.planifierTache.mockImplementation((id) => (id === 12
      ? Promise.reject(erreurHttp(503, {})) : Promise.resolve({ data: {} })))
    await enfilerReport(11, { ...REPORT, lock_version: 5 })
    await enfilerReport(12, { ...REPORT, lock_version: 7 })
    const envois = (id) => api.planifierTache.mock.calls.filter(([t]) => t === id).length
    for (const essai of [1, 2]) {
      await rejouerFile(file)
      expect(envois(12)).toBe(essai) // un 503 non final n'enchaîne aucune nouvelle passe
      expect((await file.pending()).map((op) => [op.target, op.serverError ?? null])).toEqual([[12, null]])
    }
    await rejouerFile(file)
    expect(envois(11)).toBe(1)
    const [op, ...autres] = await file.pending()
    expect(autres).toEqual([])
    expect(op.target).toBe(12)
    expect(op.serverError).toContain('Serveur indisponible')
  })

  it('PT-21 — la coche part avec son âge : le serveur la compte pour son jour', async () => {
    await enfilerCoche(41)
    const maintenant = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 12 * 3600 * 1000)
    await rejouerFile(file)
    maintenant.mockRestore()
    const { il_y_a: age } = api.terminerTache.mock.calls[0][1]
    expect(age).toBeGreaterThanOrEqual(12 * 3600)
    expect(age).toBeLessThan(12 * 3600 + 60)
  })

  it('un ajout refusé n\'arrête pas la suite : le même rejeu envoie aussi la coche', async () => {
    api.saisieRapide.mockRejectedValue(erreurHttp(400, { detail: 'Refus.' }))
    await enfilerAjout([LIGNE])
    await enfilerCoche(41)
    expect(await rejouerFile(file)).toEqual(expect.objectContaining({ flushed: 1, failed: 1, remaining: 1, jetees: [] }))
    expect(api.terminerTache).toHaveBeenCalledTimes(1)
  })

  it('quand il ne reste que des ops marquées, un rejeu les retente toutes : la seconde part', async () => {
    api.terminerTache.mockImplementation((id) => (id === 41
      ? Promise.reject(erreurHttp(400, { detail: 'Refus.' })) : Promise.resolve({ data: {} })))
    await enfilerCoche(41)
    await enfilerCoche(42)
    await file.store.save((await file.store.load()).map((op) => ({ ...op, serverError: 'Refus.' })))
    await rejouerFile(file)
    expect(api.terminerTache).toHaveBeenCalledWith(42, {}, { proprietaire: 7 })
    expect((await file.pending()).map((op) => op.target)).toEqual([41])
  })
})

describe('R2-008a — hors ligne, la PHRASE part en file : le serveur la lit au rejeu', () => {
  const lue = (titre, champs) => ({ data: { projets_communs: [], projets_nouveaux: [], lignes: [{
    ...exempleContrat('taches', 'saisie_apercu').lignes[0], index: 0, collage: 0, titre, jetons: [], alertes: [], champs,
  }] } })
  const creations = () => api.saisieRapide.mock.calls.filter(([c]) => c.apercu === false)

  it('« Test ce soir » hors ligne → au retour : aperçu de la phrase puis création de « Test » ce soir, une seule fois', async () => {
    api.saisieRapide.mockImplementation((corps) => Promise.resolve(corps.apercu
      ? lue('Test', { priorite: 0, jour_prevu: '2026-11-17', moment: 'soir' }) : { data: {} }))
    enLigne(false)
    const id = await enfilerPhrase({ textes: ['Test ce soir'], cid: 'k1', contexte: { projetId: 3, sectionId: 8 } })
    enLigne(true)
    await rejouerFile(file)
    expect(api.saisieRapide).toHaveBeenNthCalledWith(1, { texte: 'Test ce soir', ignorer: [], apercu: true }, { proprietaire: 7, cle: null })
    expect(creations()).toHaveLength(1)
    const [corps, options] = creations()[0]
    expect(corps.lignes).toEqual([expect.objectContaining({
      client_id: 'k1:0', titre: 'Test', jour_prevu: '2026-11-17', moment: 'soir', projet_id: 3, section_id: 8,
    })])
    expect(options).toEqual({ proprietaire: 7, cle: id })
    expect(await file.count()).toBe(0)
    // un second rejeu ne recrée rien : la file est vide
    await rejouerFile(file)
    expect(creations()).toHaveLength(1)
  })

  it('le jour de DÉPART de l\'écran cède à la date lue ; un Quand choisi à la main l\'emporte', async () => {
    api.saisieRapide.mockImplementation((corps) => Promise.resolve(corps.apercu
      ? lue('Appeler', { priorite: 0, jour_prevu: '2026-11-18' }) : { data: {} }))
    await enfilerPhrase({ textes: ['Appeler demain'], cid: 'k2', quandDefaut: { jour_prevu: '2026-11-17', moment: '', heure_debut: null, quelque_jour: false } })
    await enfilerPhrase({ textes: ['Appeler demain'], cid: 'k3', quand: { jour_prevu: null, moment: '', heure_debut: null, quelque_jour: true } })
    await rejouerFile(file)
    expect(creations().map(([c]) => [c.lignes[0].jour_prevu, Boolean(c.lignes[0].quelque_jour)]))
      .toEqual([['2026-11-18', false], [null, true]])
  })

  it('écrite avant-hier, elle part avec son âge : « demain » se lit au jour où elle a été écrite', async () => {
    api.saisieRapide.mockImplementation((corps) => Promise.resolve(corps.apercu ? lue('Payer', { priorite: 0 }) : { data: {} }))
    const apercus = () => api.saisieRapide.mock.calls.filter(([c]) => c.apercu).map(([c]) => c.il_y_a)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const ecrite = new Date('2035-05-05T10:00:00Z') // un téléphone réglé n'importe comment : la durée reste juste
      for (const [secondes, attendu] of [[2 * 86400, 2 * 86400], [-3600, undefined], [400 * 86400, undefined]]) {
        vi.setSystemTime(ecrite)
        await enfilerPhrase({ textes: ['Payer demain'], cid: `k${secondes}` })
        vi.setSystemTime(ecrite.getTime() + secondes * 1000)
        await rejouerFile(file)
        expect(apercus().at(-1)).toBe(attendu)
      }
    } finally { vi.useRealTimers() }
  })

  it('une coupure pendant l\'aperçu du rejeu laisse la phrase en file ; rien n\'est créé', async () => {
    api.saisieRapide.mockRejectedValue(new Error('Network Error'))
    await enfilerPhrase({ textes: ['Test ce soir'], cid: 'k4' })
    await rejouerFile(file)
    expect(creations()).toHaveLength(0)
    const [op] = await file.pending()
    expect(op.serverError ?? null).toBeNull()
  })

  it('une phrase déjà créée au rejeu précédent sort de la file sans refus', async () => {
    const doublon = lue('Rappeler Karim', { priorite: 0 })
    Object.assign(doublon.data.lignes[0], { cochee: false, doublon_de: 88 })
    api.saisieRapide.mockResolvedValue(doublon)
    await enfilerPhrase({ textes: ['Rappeler Karim'], cid: 'k5' })
    await rejouerFile(file)
    expect((await file.pending()).map((op) => op.serverError)).toEqual([])
    expect(creations()).toHaveLength(0)
  })

  it('une phrase sans aucune ligne lue reste refusée', async () => {
    api.saisieRapide.mockResolvedValue({ data: { lignes: [] } })
    await enfilerPhrase({ textes: ['…'], cid: 'k6' })
    await rejouerFile(file)
    expect((await file.pending()).map((op) => op.serverError)).toEqual(['Aucune ligne lisible.'])
  })

  it('une op ANCIENNE (format `lignes`, déjà en file sur un appareil) se rejoue toujours telle quelle', async () => {
    await file.enqueue('ajouter', { type: 'ajouter', corps: { lignes: [LIGNE] }, userId: 7, companyId: 1 }, { queuedAt: '2026-11-16T10:00:00Z' })
    await rejouerFile(file)
    expect(api.saisieRapide).toHaveBeenCalledTimes(1)
    expect(api.saisieRapide).toHaveBeenCalledWith({ lignes: [LIGNE], apercu: false }, { proprietaire: 7, cle: expect.any(String) })
    expect(await file.count()).toBe(0)
  })
})

describe('TCH100 — file d\'envoi : autre compte (invariant 31)', () => {
  it('une op faite par le compte 7 n\'est JAMAIS envoyée quand le compte courant est le 8 : jetée', async () => {
    await enfilerCoche(41)
    definirCompteFile(8, 1)
    const surJetees = vi.fn()
    const retirer = brancherRejeu({ surJetees, f: file })
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(surJetees).toHaveBeenCalledWith(1))
    retirer()
    expect(api.terminerTache).not.toHaveBeenCalled()
    expect(await file.count()).toBe(0)
  })

  const AUTRE_SOCIETE = 'Faite dans une autre société : elle partira quand tu y reviendras.'

  it('reconnexion sur place : une autre personne vide l\'appareil et relit la page ; la même ne perd rien', async () => {
    const recharger = vi.fn()
    let user = { id: 7 }
    const abonnes = new Set()
    const poser = (neuf) => { user = neuf; [...abonnes].forEach((cb) => cb()) }
    const retirer = brancherChangementDeCompte({
      getState: () => ({ auth: { user } }), subscribe: (cb) => { abonnes.add(cb); return () => abonnes.delete(cb) },
    }, recharger)
    // comme SessionProvider : l'identifiant seul, l'événement, puis le compte entier relu
    const reconnecter = (id) => {
      poser({ username: 'tapé' })
      window.dispatchEvent(new CustomEvent('taqinor:session-restored'))
      poser({ id })
    }
    ecrireJournee(7, 1, '2026-11-17', { jour: '2026-11-17' })
    enLigne(false)
    await enfilerCoche(41)
    reconnecter(7)
    await new Promise((r) => { setTimeout(r, 10) })
    expect([await file.count(), recharger.mock.calls.length]).toEqual([1, 0])
    reconnecter(8)
    await vi.waitFor(() => expect(recharger).toHaveBeenCalledTimes(1))
    expect(await file.count()).toBe(0)
    expect(lireJournee(7, 1, '2026-11-17')).toBeNull()
    ecrireJournee(8, 1, '2026-11-17', { jour: '2026-11-17' }) // l'écran de la première, encore monté
    window.dispatchEvent(new Event('pagehide'))
    expect(lireJournee(8, 1, '2026-11-17')).toBeNull()
    retirer()
  })

  it('une op faite en société 1 ne part jamais sous la société 2', async () => {
    await enfilerAjout([LIGNE])
    definirCompteFile(7, 2)
    await enfilerCoche(41)
    await rejouerFile(file)
    expect(api.saisieRapide).not.toHaveBeenCalled()
    expect(api.terminerTache).toHaveBeenCalledTimes(1) // le geste fait en société 2 part quand même
    expect((await file.pending()).map((op) => [op.op_type, op.serverError])).toEqual([['ajouter', AUTRE_SOCIETE]])
    definirCompteFile(7, 1)
    await rejouerFile(file)
    expect(api.saisieRapide).toHaveBeenCalledTimes(1)
    expect(await file.count()).toBe(0)
  })

  it('revenu en société 1, l\'op repart même derrière une op refusée et devant une op neuve', async () => {
    await enfilerCoche(41)
    await enfilerCoche(42)
    await enfilerCoche(43)
    const motifs = ['Refus.', AUTRE_SOCIETE]
    await file.store.save((await file.store.load()).map((op, i) => (motifs[i] ? { ...op, serverError: motifs[i] } : op)))
    await rejouerFile(file)
    expect(api.terminerTache.mock.calls.map(([id]) => id)).toEqual([42, 43])
    expect((await file.pending()).map((op) => [op.target, op.serverError])).toEqual([[41, 'Refus.']])
  })

  it('un 409 `autre_compte` du serveur jette l\'op, sans la marquer en erreur', async () => {
    await enfilerCoche(41)
    api.terminerTache.mockRejectedValue(erreurHttp(409, { detail: 'Autre compte.', code: 'autre_compte' }))
    const res = await rejouerFile(file)
    expect(res.jetees).toHaveLength(1)
    expect(await file.count()).toBe(0)
  })
})

describe('TCH100 — file d\'envoi : conflit entre appareils', () => {
  const actuel = exempleContrat('taches', 'tache')

  beforeEach(() => {
    api.planifierTache.mockRejectedValueOnce(erreurHttp(409, {
      detail: 'Cet enregistrement a été modifié par quelqu\'un d\'autre depuis son ouverture.',
      code: 'conflit_version', lock_version: 5, actuel,
    }))
  })

  it('deux reports hors ligne de la même tâche : le dernier gagne sans conflit', async () => {
    let version = 5
    api.planifierTache.mockReset()
    api.planifierTache.mockImplementation((id, corps) => {
      if (corps.lock_version !== version) {
        return Promise.reject(erreurHttp(409, { code: 'conflit_version', lock_version: version, actuel }))
      }
      version += 1
      return Promise.resolve({ data: {} })
    })
    enLigne(false)
    await enfilerReport(11, { ...REPORT, jour_prevu: '2026-12-07', lock_version: 5 })
    await enfilerReport(11, { ...REPORT, jour_prevu: '2026-12-09', lock_version: 5 })
    expect((await etatFile(file)).enAttente).toBe(1)
    enLigne(true)
    await rejouerFile(file)
    expect(api.planifierTache.mock.calls.map(([id, c]) => [id, c.jour_prevu, c.lock_version])).toEqual([[11, '2026-12-09', 5]])
    expect((await etatFile(file)).conflits).toEqual([])
    expect(await file.count()).toBe(0)
  })

  it('un 409 `conflit_version` garde l\'op en file et rend le conflit à l\'écran (jamais écrasé)', async () => {
    await enfilerReport(42, REPORT)
    await rejouerFile(file)
    const etat = await etatFile(file)
    expect(etat.conflits).toEqual([expect.objectContaining({ lockVersion: 5, actuel })])
    expect(etat.refusees).toEqual([])
    expect(await file.count()).toBe(1)
  })

  it('« Garder la mienne » renvoie la même action avec le lock_version de l\'autre appareil', async () => {
    await enfilerReport(42, REPORT)
    await rejouerFile(file)
    const [{ opId }] = (await etatFile(file)).conflits
    await garderLaMienne(opId, file)
    await rejouerFile(file)
    expect(api.planifierTache).toHaveBeenLastCalledWith(42, { ...REPORT, lock_version: 5 }, { proprietaire: 7, cle: expect.any(String) })
    expect(await file.count()).toBe(0)
  })

  it('« Prendre l\'autre » retire l\'op et rend l\'état `actuel` de l\'autre appareil', async () => {
    await enfilerReport(42, REPORT)
    await rejouerFile(file)
    const [{ opId }] = (await etatFile(file)).conflits
    expect(await prendreLAutre(opId, file)).toEqual(actuel)
    expect(await file.count()).toBe(0)
    expect(api.planifierTache).toHaveBeenCalledTimes(1)
  })

  it('un conflit survit au rechargement de la page', async () => {
    const store = memoryStore()
    const avant = creerFile({ store })
    await enfilerReport(42, REPORT, avant)
    await rejouerFile(avant)
    await enfilerAjout([LIGNE], avant) // une autre op attend : le conflit n'est pas retenté au rechargement

    vi.resetModules() // rechargement : la mémoire du module est perdue, le stockage de l'appareil reste
    const page = await import('./captureQueue')
    const apiPage = await import('../../../api/tachesApi')
    const relue = page.creerFile({ store })
    page.definirCompteFile(7, 1)
    const etat = await page.etatFile(relue)
    expect(etat.conflits).toEqual([expect.objectContaining({ lockVersion: 5, actuel })])
    expect(etat.refusees).toEqual([])
    expect(etat.enAttente).toBe(1)

    // un autre compte ne voit jamais ce conflit ; le premier le retrouve
    page.definirCompteFile(8, 1)
    expect((await page.etatFile(relue)).conflits).toEqual([])
    page.definirCompteFile(7, 1)
    await page.garderLaMienne(etat.conflits[0].opId, relue)
    expect(window.localStorage.getItem('taches:conflits:7')).toBeNull()
    apiPage.planifierTache.mockResolvedValue({ data: {} })
    apiPage.saisieRapide.mockResolvedValue({ data: {} })
    await page.rejouerFile(relue)
    expect(apiPage.planifierTache).toHaveBeenLastCalledWith(42, { ...REPORT, lock_version: 5 }, { proprietaire: 7, cle: expect.any(String) })
    expect(await relue.count()).toBe(0)
  })

  it('un refus 400 reste en file, marqué avec son message, jusqu\'à un abandon explicite', async () => {
    api.terminerTache.mockRejectedValue(erreurHttp(400, { detail: 'Tâche annulée.' }))
    const id = await enfilerCoche(41)
    await rejouerFile(file)
    const [op] = await file.pending()
    expect(op.serverError).toBe('Tâche annulée.')
    expect((await etatFile(file)).refusees).toHaveLength(1)
    await abandonner(id, file)
    expect(await file.count()).toBe(0)
  })
})

describe('TCH100 — cache par compte et par jour, vidé à la déconnexion', () => {
  const MAINTENANT = new Date('2026-11-17T15:02:00')

  it('une journée par compte : un autre jour remplace le précédent, un autre compte n\'est jamais lu', () => {
    expect(ecrireJournee(7, 1, '2026-11-16', { a: 1 }, MAINTENANT)).toBe(true)
    expect(ecrireJournee(7, 1, '2026-11-17', { a: 2 }, MAINTENANT)).toBe(true)
    expect(ecrireJournee(8, 1, '2026-11-17', { a: 3 }, MAINTENANT)).toBe(true)
    expect(lireJournee(7, 1, '2026-11-16')).toBeNull()
    expect(lireJournee(7, 1, '2026-11-17').donnees).toEqual({ a: 2 })
    expect(lireJournee(8, 1, '2026-11-17').donnees).toEqual({ a: 3 })
    expect(window.localStorage.getItem(cleCache(7, 1, '2026-11-17'))).not.toBeNull()
  })

  it('« dernière synchro » est l\'heure de la dernière lecture gardée pour CE compte', () => {
    expect(derniereSynchro(7, 1)).toBeNull()
    ecrireJournee(7, 1, '2026-11-17', {}, MAINTENANT)
    expect(derniereSynchro(7, 1)).toBe('15:02')
    expect(derniereSynchro(8, 1)).toBeNull()
  })

  it('la société 2 ne lit jamais la journée gardée en société 1', () => {
    const jour = '2026-12-05'
    ecrireJournee(7, 1, jour, { titre: 'Société 1' }, MAINTENANT)
    ecrireProjetsCache(7, 1, 'liste', { titre: 'Projets 1' })
    expect(lireJournee(7, 2, jour)).toBeNull()
    expect(derniereSynchro(7, 2)).toBeNull()
    expect(lireProjetsCache(7, 2, 'liste')).toBeNull()
    // une lecture en ligne en société 2, puis retour en 1 hors ligne : la journée de 1 est toujours là
    ecrireJournee(7, 2, jour, { titre: 'Société 2' }, new Date('2026-12-05T16:00:00'))
    expect(lireJournee(7, 1, jour).donnees).toEqual({ titre: 'Société 1' })
    expect(derniereSynchro(7, 1)).toBe('15:02')
    expect(lireProjetsCache(7, 1, 'liste').donnees).toEqual({ titre: 'Projets 1' })
    expect(window.localStorage.getItem('taches:aujourdhui:7:1:2026-12-05')).not.toBeNull()
  })

  it('`taqinor:auth-logout` vide le cache et la file', async () => {
    ecrireJournee(7, 1, '2026-11-17', {}, MAINTENANT)
    await enfilerCoche(41)
    const retirerCache = viderCacheALaDeconnexion()
    const retirer = brancherRejeu({ f: file })
    window.dispatchEvent(new Event('taqinor:auth-logout'))
    await vi.waitFor(async () => expect(await file.count()).toBe(0))
    expect(lireJournee(7, 1, '2026-11-17')).toBeNull()
    retirer()
    retirerCache()
  })

  it('le stockage refusé ne casse rien : on lit « rien »', () => {
    const espion = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('plein') })
    expect(ecrireJournee(7, 1, '2026-11-17', {}, MAINTENANT)).toBe(false)
    espion.mockRestore()
    expect(viderCache()).toBe(0)
  })
})

describe('TCH100 — dans la coquille', () => {
  const magasin = { getState: () => ({ auth: { user: { id: 7, active_company_id: 1 } } }), subscribe: () => () => {}, dispatch: () => {} }
  const monter = (enfants = null) => render(
    h(Provider, { store: magasin },
      h(MemoryRouter, { initialEntries: ['/taches/aujourdhui'] },
        h(CoquilleTaches, { ecran: 'aujourdhui', titre: "Aujourd'hui" }, enfants))),
  )
  beforeEach(() => { reinitialiserGestes() })
  afterEach(() => { reinitialiserGestes() })

  it('hors ligne : « Hors ligne · dernière synchro à 15:02 » (heure du cache du compte) et « En attente d\'envoi (2) »', async () => {
    ecrireJournee(7, 1, '2026-11-17', {}, new Date('2026-11-17T15:02:00'))
    enLigne(false)
    await enfilerCoche(41)
    await enfilerReport(42, REPORT)
    monter()
    expect(await screen.findByText(/Hors ligne · dernière synchro à 15:02/)).toBeInTheDocument()
    expect(await screen.findByText("En attente d'envoi (2)")).toBeInTheDocument()
    expect(api.terminerTache).not.toHaveBeenCalled()
  })

  it('en ligne, la file se rejoue à l\'ouverture de l\'écran et le compteur disparaît', async () => {
    await enfilerCoche(41)
    monter()
    await vi.waitFor(() => expect(api.terminerTache).toHaveBeenCalledWith(41, {}, { proprietaire: 7 }))
    await vi.waitFor(() => expect(screen.queryByText(/En attente d'envoi/)).toBeNull())
  })

  it('au montage, une op d\'un autre compte retirée est dite', async () => {
    const phrase = "Une action d'un autre compte a été retirée de la file."
    const sans = monter()
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Geste effectué' })).toBeNull())
    sans.unmount()

    await file.enqueue('cocher', { tacheId: 41, userId: 8, companyId: 1 })
    monter()
    window.dispatchEvent(new Event('online')) // les deux rejeux courent ensemble : un seul message à l'écran
    expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent(phrase)
    expect(screen.getAllByRole('group', { name: 'Geste effectué' })).toHaveLength(1)
    expect(api.terminerTache).not.toHaveBeenCalled()
    expect(await file.count()).toBe(0)
  })

  it('un geste refusé reste dit avec son motif et s\'abandonne', async () => {
    const motif = 'Le module Tâches n\'est pas activé pour votre rôle.'
    api.saisieRapide.mockRejectedValue(erreurHttp(403, { detail: motif }))
    api.planifierTache.mockRejectedValue(erreurHttp(409, {
      detail: 'Modifiée.', code: 'conflit_version', lock_version: 5, actuel: exempleContrat('taches', 'tache'),
    }))
    enLigne(false)
    await enfilerAjout([LIGNE])
    await enfilerReport(42, REPORT)
    enLigne(true)
    const ligne = () => screen.queryByText(`Non envoyée : « ${LIGNE.titre} » · ${motif}`)

    const { unmount } = monter()
    await screen.findByRole('group', { name: 'Conflit entre appareils' })
    await vi.waitFor(() => expect(ligne()).toBeInTheDocument())
    expect(ligne().closest('[role="status"]')).not.toBeNull()
    // l'op en conflit garde son bandeau, jamais une ligne « Non envoyée »
    expect(screen.getAllByText(/^Non envoyée/)).toHaveLength(1)
    unmount()

    monter() // rechargement de l'écran : l'op marquée est relue de la file
    await vi.waitFor(() => expect(ligne()).toBeInTheDocument())
    await userEvent.setup().click(screen.getByRole('button', { name: 'Abandonner' }))
    await vi.waitFor(() => expect(ligne()).toBeNull())
    expect((await file.pending()).map((op) => op.op_type)).toEqual(['reporter'])
  })

  it('une coche refusée (tâche supprimée ailleurs) dit DE QUELLE tâche il s\'agit ; le bandeau de conflit aussi', async () => {
    api.terminerTache.mockRejectedValue(erreurHttp(404, { detail: 'Introuvable.' }))
    api.planifierTache.mockRejectedValue(erreurHttp(409, {
      detail: 'Modifiée.', code: 'conflit_version', lock_version: 5, actuel: exempleContrat('taches', 'tache'),
    }))
    enLigne(false)
    await enfilerCoche({ id: 41, titre: 'Envoyer la brochure' })
    await enfilerReport(42, REPORT)
    enLigne(true)
    monter()
    expect(await screen.findByText(/^Non envoyée : « Envoyer la brochure » · /)).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Conflit entre appareils' })).toHaveTextContent(exempleContrat('taches', 'tache').titre)
  })

  it('une fois la file rejouée au retour, « Partira dès le retour du réseau » s\'en va et les écrans se relisent, même si tout est refusé', async () => {
    const relu = vi.fn()
    window.addEventListener('taqinor:taches:creees', relu)
    try {
      enLigne(false)
      monter()
      await act(async () => { await cocherTache({ id: 41, titre: 'Envoyer la brochure' }) })
      expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Partira dès le retour du réseau')
      api.terminerTache.mockRejectedValue(erreurHttp(404, { detail: 'Introuvable.' }))
      enLigne(true)
      await act(async () => { window.dispatchEvent(new Event('online')) })
      await vi.waitFor(() => expect(relu).toHaveBeenCalledTimes(1))
      await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Geste effectué' })).toBeNull())
    } finally { window.removeEventListener('taqinor:taches:creees', relu) }
  })

  it('au plus trois lignes refusées, puis « et {k} autres » ; jamais celles d\'un autre compte', async () => {
    enLigne(false)
    for (const [i, userId] of [7, 7, 7, 7, 7, 8].entries()) {
      await file.enqueue('cocher', { tacheId: i, userId, companyId: 1 }, { clientOpId: `op${i}` })
    }
    await file.store.save((await file.store.load()).map((op) => ({ ...op, serverError: `Refus ${op.client_op_id}` })))
    monter()
    expect(await screen.findByText('et 2 autres')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Abandonner' })).toHaveLength(3)
    expect(screen.queryByText('Non envoyée : Refus op5')).toBeNull()
  })

  it('un conflit dont le détail est perdu est dit en français, jamais son code', async () => {
    enLigne(false)
    await file.enqueue('reporter', { tacheId: 42, userId: 7, companyId: 1 }, { clientOpId: 'perdu' })
    await file.store.save((await file.store.load()).map((op) => ({ ...op, serverError: 'conflit_version' })))
    monter()
    expect(await screen.findByText('Non envoyée : Modifiée sur ton autre appareil')).toBeInTheDocument()
    expect(screen.queryByText(/conflit_version/)).toBeNull()
  })

  it('hors ligne, un geste marqué `data-necessite-reseau` est grisé : rien ne part, « Possible une fois connecté »', async () => {
    const geste = vi.fn()
    enLigne(false)
    const { unmount } = monter(h('button', { type: 'button', 'data-necessite-reseau': '', onClick: geste }, 'Étiqueter'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Étiqueter' }))
    expect(geste).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Possible une fois connecté')
    unmount()

    enLigne(true)
    monter(h('button', { type: 'button', 'data-necessite-reseau': '', onClick: geste }, 'Étiqueter'))
    await user.click(screen.getByRole('button', { name: 'Étiqueter' }))
    expect(geste).toHaveBeenCalledTimes(1)
  })

  it('un conflit d\'une op en file se règle par le bandeau : « Garder la mienne » renvoie avec la version de l\'autre', async () => {
    api.planifierTache.mockRejectedValueOnce(erreurHttp(409, {
      detail: 'Modifiée.', code: 'conflit_version', lock_version: 5, actuel: exempleContrat('taches', 'tache'),
    }))
    await enfilerReport(42, REPORT)
    monter()
    const bandeau = await screen.findByRole('group', { name: 'Conflit entre appareils' })
    expect(bandeau).toHaveTextContent('Modifiée sur ton autre appareil à 10:42')
    await userEvent.setup().click(within(bandeau).getByRole('button', { name: 'Garder la mienne' }))
    await vi.waitFor(() => expect(api.planifierTache).toHaveBeenLastCalledWith(42, { ...REPORT, lock_version: 5 }, { proprietaire: 7, cle: expect.any(String) }))
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Conflit entre appareils' })).toBeNull())
  })
})
