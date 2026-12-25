import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   CÂBLAGES du lot 2 (Groupe CALX) côté PAGE HÔTE. Les lanes du lot ont écrit des
   modules autonomes et testés qui n'avaient AUCUN appelant : ce fichier prouve les
   lignes d'appel qui les branchent, et RIEN d'autre.

   1. CALX104/CALX403 — la page lit `GET /calepinage/parametres/` et transmet les
      sections `zones_types` + `degagements` TELLES QUELLES au builder
      (`reglagesAtelier`). Sans elles, l'atelier ne propose aucun gabarit d'obstacle
      et ne préremplit aucune largeur d'allée : du code sans appelant.
   2. CALX132 — l'empreinte OSM (`roof-footprint`) porte un bloc `batiment`
      (hauteur/niveaux) que la page JETAIT : elle ne lisait que `polygon`. Il est
      désormais PROPOSÉ au panneau Bâtiment, jamais appliqué d'office.

   PACT13 — les charges utiles viennent des exemples COMMITTÉS, jamais d'un objet
   tapé à la main.
   ========================================================================== */

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

const setBatimentOsmPropose = vi.fn()

import '../../test/toitureDesignHarnessCalepinage'
import {
  initRoofToolPro8, rendreCalepinage, rendreLead, reinitialiserBootMinimal, stubberEmpreinteOsm,
} from '../../test/toitureDesignHarness'
import api from '../../api/axios'
import crmApi from '../../api/crmApi'
import calepinageApi from '../../api/calepinageApi'
import { reessayerRelecture, useEtatLecturePret, useRelireAuRetour } from '../../features/calepinage/commun/lecturePretAEnvoyer'

stubberEmpreinteOsm()

const CTX = exempleContrat('calepinage', 'calepinage_design_context')
const PARAMETRES = exempleContrat('calepinage', 'parametres_calepinage')
const EMPREINTE = exempleContrat('calepinage', 'calepinage_empreinte_osm')

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserBootMinimal({ setBatimentOsmPropose })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CALX104/CALX403 câblage — les réglages société atteignent enfin l’atelier', () => {
  it('transmet `zones_types` et `degagements` TELS QUELS au builder', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.parametres.get.mockResolvedValue(
      reponseContrat('calepinage', 'parametres_calepinage'))

    rendreCalepinage(CTX.calepinage.id)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    // (l'écran lit déjà cette porte ailleurs — CAL71 : on n'affirme donc pas un
    // compte d'appels, seulement que la section atteint bien le builder)
    expect(calepinageApi.parametres.get).toHaveBeenCalled()
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.reglagesAtelier).toEqual({
      zones_types: PARAMETRES.zones_types,
      degagements: PARAMETRES.degagements,
      pays: PARAMETRES.imagerie.pays, // ACAL962 — le pays réglé de la société, lu de l'exemple du contrat
      simulation: null, // ACAL714 — aucun des 3 réglages d'ombrage saisi dans l'exemple
    })
  })

  it('un refus de droits ou une panne réseau ne bloque pas le boot (aucune cote de repli)', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.parametres.get.mockRejectedValue(new Error('403'))

    rendreCalepinage(CTX.calepinage.id)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].reglagesAtelier).toBeNull()
  })
})

describe('CALX132 câblage — la hauteur OSM est PROPOSÉE au panneau Bâtiment', () => {
  /** Le mode LEAD est le seul qui interroge `roof-footprint` (pin sans contour). */
  function leadSansContour() {
    return {
      id: 42,
      full_name: 'Client test',
      ville: 'Casablanca',
      roof_outline: null,
      roof_point: { lat: 33.59, lng: -7.6 },
      repere_toit: { pin: { lat: 33.59, lng: -7.6 }, source: 'roof_point', contour_utilisable: false },
      latitude: 33.59,
      longitude: -7.6,
    }
  }

  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (String(url).includes('/crm/leads/')) {
        return Promise.resolve({ data: leadSansContour() })
      }
      if (String(url).includes('roof-config')) {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k' } })
      }
      return Promise.resolve({ data: {} })
    })
  })

  it('le bloc `batiment` de l’empreinte part vers `setBatimentOsmPropose`', async () => {
    crmApi.getRoofFootprint.mockResolvedValue({ data: EMPREINTE })

    rendreLead(42, '/toiture/:id')

    await waitFor(() => expect(setBatimentOsmPropose).toHaveBeenCalled())
    expect(setBatimentOsmPropose).toHaveBeenCalledWith(EMPREINTE.batiment)
  })

  it('sans bloc `batiment`, RIEN n’est proposé (jamais une hauteur inventée)', async () => {
    crmApi.getRoofFootprint.mockResolvedValue({
      data: { polygon: EMPREINTE.polygon },
    })

    rendreLead(42, '/toiture/:id')

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(setBatimentOsmPropose).not.toHaveBeenCalled()
  })
})

describe('ACAL2029 — le calcul de l’outil est relu au retour du réseau et sur « Réessayer la lecture »', () => {
  const majChiffrage = vi.fn()
  const relu = () => Promise.resolve(structuredClone(reponseContrat('calepinage', 'calepinage_design_context')))

  it.each([
    ['le retour du réseau (événement online)', () => window.dispatchEvent(new Event('online'))],
    ['« Réessayer la lecture »', () => reessayerRelecture(CTX.calepinage.id)],
  ])('%s relit le contexte et passe le bloc relu à l’outil', async (_cas, geste) => {
    reinitialiserBootMinimal({ setBatimentOsmPropose, majChiffrage })
    calepinageApi.calepinages.designContext.mockImplementation(relu)
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(majChiffrage).toHaveBeenCalled())
    const lectures = calepinageApi.calepinages.designContext.mock.calls.length
    const passes = majChiffrage.mock.calls.length

    geste()

    await waitFor(() => expect(calepinageApi.calepinages.designContext.mock.calls.length).toBeGreaterThan(lectures))
    await waitFor(() => expect(majChiffrage.mock.calls.length).toBeGreaterThan(passes))
    // Lot 55 — le bloc relu, sans le drapeau « relecture en cours » une fois la suite de relectures finie.
    await waitFor(() => expect(majChiffrage.mock.calls.at(-1)[0]).toEqual(CTX.chiffrage ?? null), { timeout: 3000 })
  })

  it('relecture en échec (réseau présent, serveur muet) : l’outil reçoit le signal `majChiffrage(null)` et garde ses valeurs, dites', async () => {
    reinitialiserBootMinimal({ setBatimentOsmPropose, majChiffrage })
    calepinageApi.calepinages.designContext.mockImplementation(relu)
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(majChiffrage).toHaveBeenCalled())
    calepinageApi.calepinages.designContext.mockRejectedValue(new Error('réseau'))
    const avertir = vi.spyOn(console, 'warn').mockImplementation(() => {})

    reessayerRelecture(CTX.calepinage.id)

    await waitFor(() => expect(majChiffrage).toHaveBeenLastCalledWith(null))
    avertir.mockRestore()
  })
})

// Lot 55 (rejeu 24) — réseau revenu : « recalcul en cours » restait 90 s, une seule relecture partait (trop tôt, encore à
// l'ancienne taille, ou en échec) et plus rien. Attendu : relire JUSQU'À la taille de la pose, en reprises bornées et
// espacées, puis la phrase honnête et « Réessayer la lecture » ; jamais « recalcul en cours » sans relecture en cours.
describe('Lot 55 — retour du réseau : reprises bornées jusqu’à la taille de la pose, puis la phrase honnête', () => {
  const POSE = 8.12 // kWc de la pose affichée ; le contexte du contrat sert le dernier calcul à 71 kWc
  const ID = CTX.calepinage.id
  // Lot 58 — `recalcul` : le serveur dit qu'une file recalcule la conception (`chiffrage.recalcul_en_cours`).
  const contexte = (kwc, recalcul = false) => () => {
    const r = structuredClone(reponseContrat('calepinage', 'calepinage_design_context'))
    r.data.chiffrage.kwc.valeur = kwc
    if (recalcul) r.data.chiffrage.recalcul_en_cours = true
    return Promise.resolve(r)
  }
  const echec = () => Promise.reject(new Error('réseau'))
  // Le constructeur réduit à la ligne qu'il peint sous l'économie (optimizer.ts::etiquetteEconomie) : il garde ses valeurs
  // tant que le bloc n'a pas la taille de la pose, et ne dit « recalcul en cours » que si la page hôte relit encore.
  let carte = null
  const ligne = () => carte.querySelector('[data-economie-etat]')
  const outil = vi.fn((c) => {
    ligne().textContent = c?.kwc?.valeur === POSE ? 'au dernier enregistrement'
      : `valeurs du dernier calcul, ${c?.relecture === 'en_cours' ? 'recalcul en cours' : 'relecture impossible'}`
  })
  const lectures = () => calepinageApi.calepinages.designContext.mock.calls.length
  // Le temps avance par pas de 500 ms, chacun dans son `act` : React peint entre deux minuteries, comme à l'écran.
  // `horloge` : le temps écoulé depuis `online` (seules les minuteries sont factices), lu par le serveur doublé.
  let horloge = 0
  const avancer = async (ms) => { for (let t = 0; t < ms; t += 500) { horloge += 500; await act(() => vi.advanceTimersByTimeAsync(500)) } }

  async function retourDuReseau(suite, serveur = null) {
    carte = document.createElement('dl')
    carte.innerHTML = '<dd id="rp9-reco-savings"></dd><p data-economie-etat></p>'
    document.body.appendChild(carte)
    reinitialiserBootMinimal({ setBatimentOsmPropose, majChiffrage: outil })
    calepinageApi.calepinages.designContext.mockImplementation(contexte(71))
    rendreCalepinage(ID)
    await waitFor(() => expect(outil).toHaveBeenCalled())
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    if (serveur) calepinageApi.calepinages.designContext.mockImplementation(serveur)
    suite.forEach((reponse) => calepinageApi.calepinages.designContext.mockImplementationOnce(reponse))
    const avant = lectures()
    horloge = 0
    await act(async () => { window.dispatchEvent(new Event('online')) })
    return avant
  }
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })
  afterEach(() => { vi.useRealTimers(); carte?.remove(); vi.restoreAllMocks() })

  it.each([
    ['la première relecture échoue, la reprise rend la taille de la pose', [echec, contexte(POSE)]],
    ['la première relecture rend l’ancienne taille, la reprise la bonne', [contexte(71), contexte(POSE)]],
  ])('%s : le calcul arrive sans geste, puis plus aucune relecture', async (_cas, suite) => {
    const avant = await retourDuReseau(suite)
    expect(lectures()).toBe(avant + 1)
    expect(ligne().textContent).not.toBe('au dernier enregistrement')
    await avancer(60_000)
    expect(lectures()).toBe(avant + 2)
    expect(outil.mock.calls.at(-1)[0].kwc.valeur).toBe(POSE)
    expect(ligne().textContent).toBe('au dernier enregistrement')
    expect(renderHook(() => useEtatLecturePret(ID)).result.current).toBeNull()
  })

  it('reprises épuisées : « relecture impossible » et « Réessayer la lecture », plus jamais « recalcul en cours » ; le geste relance la même suite', async () => {
    const avant = await retourDuReseau([])
    expect(ligne().textContent).toBe('valeurs du dernier calcul, recalcul en cours') // une relecture est en cours : c'est vrai
    await avancer(60_000)
    expect(lectures()).toBe(avant + 4) // la première relecture et trois reprises (1,5 s, 3 s, 6 s), le verdict 12 s après
    expect(ligne().textContent).toBe('valeurs du dernier calcul, relecture impossible')
    expect(renderHook(() => useEtatLecturePret(ID)).result.current).toBe('non_relu') // « Réessayer la lecture » est offert
    await avancer(60_000)
    expect(lectures()).toBe(avant + 4)
    await act(async () => { reessayerRelecture(ID) })
    await avancer(60_000)
    expect(lectures()).toBe(avant + 8)
    expect(ligne().textContent).toBe('valeurs du dernier calcul, relecture impossible')
  })

  it.each([
    ['une nouvelle coupure', () => window.dispatchEvent(new Event('offline'))],
    ['le démontage', () => cleanup()],
  ])('%s arrête les reprises (minuteries nettoyées)', async (_cas, arret) => {
    const avant = await retourDuReseau([])
    await act(async () => { arret() })
    await avancer(60_000)
    expect(lectures()).toBe(avant + 1)
  })

  // Lot 58 (rejeu 25) — la conception se recalcule EN FILE après l'écriture : la nouvelle taille n'est servie qu'à 25 s,
  // après le verdict du calendrier fixe (22,5 s). Seul le bouton, plus tard, la trouvait. Attendu : tant que le serveur
  // dit « recalcul en cours », les reprises continuent (12 s d'écart, plafond 90 s) ; signal jamais servi : le lot 55.
  const recalculA25s = (signal) => () => (horloge < 25_000 ? contexte(71, signal) : contexte(POSE))()
  it.each([
    ['le serveur dit « recalcul en cours » : `online`, SANS geste, finit sur la taille de la pose', true, 'au dernier enregistrement', null],
    ['signal jamais servi : le calendrier du lot 55, puis la phrase honnête', false, 'valeurs du dernier calcul, relecture impossible', 'non_relu'],
  ])('Lot 58 — %s', async (_cas, signal, attendue, etat) => {
    await retourDuReseau([], recalculA25s(signal))
    await avancer(60_000)
    expect(ligne().textContent).toBe(attendue)
    expect(renderHook(() => useEtatLecturePret(ID)).result.current).toBe(etat)
  })

  // ACAL1501 (réserve) — après « Retirer un panneau » puis « Enregistrer », la relecture unique arrive pendant le recalcul :
  // la puce restait sans chiffre jusqu'au rechargement. Le signal du serveur suffit à lancer la suite, sans `online`.
  it('ACAL1501 — le serveur dit « recalcul en cours » après l’enregistrement : relu de lui-même jusqu’à la fin du recalcul', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const relire = vi.fn()
    let enFile = false
    const vue = renderHook(() => useRelireAuRetour(ID, relire, () => false, () => enFile))
    enFile = true
    vue.rerender()
    expect(relire).not.toHaveBeenCalled() // la relecture d'après enregistrement vient de partir
    await avancer(5_000)
    expect(relire).toHaveBeenCalledTimes(2) // 1,5 s puis 4,5 s
    enFile = false
    vue.rerender()
    await avancer(60_000)
    expect(relire).toHaveBeenCalledTimes(2)
    expect(renderHook(() => useEtatLecturePret(ID)).result.current).toBeNull()
  })

  it('Lot 58 — signal servi sans fin, taille jamais servie : le plafond arrête les reprises, puis la phrase honnête', async () => {
    const avant = await retourDuReseau([], contexte(71, true))
    await avancer(120_000)
    expect(lectures()).toBe(avant + 9) // 0 ; 1,5 ; 4,5 ; 10,5 ; puis toutes les 12 s jusqu'à 70,5 s — verdict à 82,5 s (< 90 s)
    expect(ligne().textContent).toBe('valeurs du dernier calcul, relecture impossible')
    expect(renderHook(() => useEtatLecturePret(ID)).result.current).toBe('non_relu')
    await avancer(60_000)
    expect(lectures()).toBe(avant + 9) // jamais une boucle sans fin
  })
})
