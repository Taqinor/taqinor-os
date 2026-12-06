/* VTA10 — tests du BRANCHEMENT offline de l'app Visites, PAS du moteur.
   Le moteur (Outbox/BinaryOutbox, idempotence, rejeu, quotas) a déjà ses
   propres tests dans `lib/`/`features/installations/offline/` : on ne les
   redouble pas. Ce qu'on vérifie ici, et seulement cela :
     1. un envoi qui PASSE ne met rien en file ;
     2. une panne RÉSEAU (erreur sans `response`) met l'op dans LA file de la
        plateforme — la file de module `visites` pour les mesures, l'unique
        file binaire pour les photos ;
     3. un refus APPLICATIF (4xx) est RELANCÉ, jamais enterré dans la file.
*/
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../api/visitesApi', () => ({
  default: {
    patchVisiteMesures: vi.fn(),
    uploadVisitePhoto: vi.fn(),
    // AVIS20 — la fin de visite
    demarrerRouteVisite: vi.fn(),
    arriverVisite: vi.fn(),
    qualifierVisite: vi.fn(),
    updateVisite: vi.fn(),
    terminerVisite: vi.fn(),
  },
}))
// compressImage est inopérant hors navigateur (pas de canvas) : on le neutralise
// pour que le test porte sur le BRANCHEMENT, pas sur la recette de compression.
vi.mock('../../ui/file-utils', () => ({ compressImage: vi.fn(async (f) => f) }))
// AVIS301 — le refus applicatif d'un envoi marqué silencieux est montré par le branchement.
vi.mock('../../lib/toast', async (importOriginal) => ({
  ...(await importOriginal()), toastError: vi.fn(),
}))

import visitesApi from '../../api/visitesApi'
import { compressImage } from '../../ui/file-utils'
import { toastError } from '../../lib/toast'
import {
  MODULE_VISITES, VISITE_OPS, enregistrerMesures, envoyerPhotoVisite,
  pointerJalon, enregistrerQualification, enregistrerRetourTerrain, terminerVisite,
  installerVidageAuPremierPlan, viderFilesVisites, opsEnAttente, CONFIG_ENVOI_VISITE,
  etatSynchro, EtatSynchro, LIBELLE_SYNCHRO,
  demanderStockagePersistant, _oublierPersistance, sondeReseau, URL_SONDE,
  lireBrouillon, ecrireBrouillon, effacerBrouillon, compterFileVisites, phraseFileVisites,
} from './visitesOffline'
import EtatFileVisites from './EtatFileVisites'
import { CADRAGE_GENERIQUE, cadragePourEmplacement, emplacementSuivantManquant } from './cadragePhoto'
import { render, screen, act } from '@testing-library/react'
import { OfflineBanner } from '../../ui/OfflineState'
import { publierEtatReseau } from '../../lib/sondeReseau'
import userEvent from '@testing-library/user-event'
import {
  OFFLINE_MODULES, Outbox, getModuleOutbox, oublierFilesModules, purgeModuleOutboxes,
  setModuleSender,
} from '../../lib/offlineOutbox'
import { createModuleOutboxStore } from '../../lib/offlineStore'
import { binaryOutbox, BINARY_OPS } from '../installations/offline/fieldOutbox'

const erreurReseau = () => Object.assign(new Error('Network Error'), { response: undefined })
const erreur400 = () => Object.assign(new Error('Bad Request'), {
  response: { status: 400, data: { erreurs: { largeur_mur_cm: 'Obligatoire.' } } },
})

const fichier = () => ({
  name: 'toit.jpg',
  type: 'image/jpeg',
  arrayBuffer: async () => new ArrayBuffer(8),
})

describe('VTA10 — branchement de l’app Visites sur la primitive offline', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await purgeModuleOutboxes()
    await binaryOutbox.clear()
  })

  it('déclare le module `visites` dans LA liste de la plateforme (jamais un 2e outbox)', () => {
    expect(OFFLINE_MODULES).toContain(MODULE_VISITES)
  })

  it('mesures — en ligne : appel direct, rien en file', async () => {
    visitesApi.patchVisiteMesures.mockResolvedValue({ data: { id: 7 } })
    const res = await enregistrerMesures(7, 'local_onduleur', { largeur_mur_cm: 120 })
    expect(res.queued).toBe(false)
    expect(visitesApi.patchVisiteMesures).toHaveBeenCalledWith(
      7, 'local_onduleur', { largeur_mur_cm: 120 }, CONFIG_ENVOI_VISITE)
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
  })

  it('mesures — panne réseau : l’op part dans la file de module `visites`', async () => {
    visitesApi.patchVisiteMesures.mockRejectedValue(erreurReseau())
    const res = await enregistrerMesures(7, 'local_onduleur', { largeur_mur_cm: 120 })
    expect(res.queued).toBe(true)
    const ops = await getModuleOutbox(MODULE_VISITES).pending()
    expect(ops).toHaveLength(1)
    expect(ops[0].op_type).toBe(VISITE_OPS.MESURES)
    expect(ops[0].payload).toMatchObject({ visite: 7, categorie: 'local_onduleur' })
    expect(ops[0].target).toBe(7)
  })

  it('mesures — porte_base_updated_at : la version lue part avec l’op en file', async () => {
    visitesApi.patchVisiteMesures.mockRejectedValue(erreurReseau())
    await enregistrerMesures(7, 'toiture', { pente_deg: 15 }, '2026-10-01T08:00:00.000Z')
    const ops = await getModuleOutbox(MODULE_VISITES).pending()
    expect(ops[0].payload.base_updated_at).toBe('2026-10-01T08:00:00.000Z')
  })

  it('mesures — seule la 1re op en file d’une visite porte la base (pas de faux conflit sur ses propres ops)', async () => {
    visitesApi.patchVisiteMesures.mockRejectedValue(erreurReseau())
    await enregistrerMesures(7, 'toiture', { pente_deg: 15 }, '2026-10-01T08:00:00.000Z')
    await enregistrerMesures(7, 'tableau', { type_alimentation: 'mono' }, '2026-10-01T08:00:00.000Z')
    const ops = await getModuleOutbox(MODULE_VISITES).pending()
    expect(ops).toHaveLength(2)
    expect(ops[0].payload.base_updated_at).toBe('2026-10-01T08:00:00.000Z')
    expect(ops[1].payload).not.toHaveProperty('base_updated_at')
  })

  it('mesures — sans version lue : aucune clé base_updated_at (garde opt-in)', async () => {
    visitesApi.patchVisiteMesures.mockRejectedValue(erreurReseau())
    await enregistrerMesures(7, 'toiture', { pente_deg: 15 })
    const ops = await getModuleOutbox(MODULE_VISITES).pending()
    expect(ops[0].payload).not.toHaveProperty('base_updated_at')
  })

  it('mesures — refus applicatif 400 : relancé, jamais mis en file', async () => {
    visitesApi.patchVisiteMesures.mockRejectedValue(erreur400())
    await expect(enregistrerMesures(7, 'local_onduleur', {})).rejects.toBeTruthy()
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
  })

  it('photo — en ligne : compressée puis envoyée, rien en file', async () => {
    visitesApi.uploadVisitePhoto.mockResolvedValue({ data: { id: 7 } })
    const res = await envoyerPhotoVisite(7, { slotCode: 'toiture_vue_generale', fichier: fichier() })
    expect(res.queued).toBe(false)
    // AVPH1 — définition utile gardée : bord long ≥ 2000 px (2560), q0.85.
    expect(compressImage).toHaveBeenCalledWith(expect.any(Object), { maxDimension: 2560, quality: 0.85 })
    expect(await binaryOutbox.count()).toBe(0)
  })

  it('photo — panne réseau : la photo rejoint L’UNIQUE file binaire', async () => {
    visitesApi.uploadVisitePhoto.mockRejectedValue(erreurReseau())
    const res = await envoyerPhotoVisite(7, {
      slotCode: 'toiture_vue_generale', fichier: fichier(), gpsLat: 33.4, gpsLng: -7.6,
    })
    expect(res.queued).toBe(true)
    const ops = await binaryOutbox.pending()
    expect(ops).toHaveLength(1)
    expect(ops[0].op_type).toBe(BINARY_OPS.PHOTO_VISITE)
    expect(ops[0].meta).toMatchObject({ visite: 7, slot_code: 'toiture_vue_generale' })
  })

  // AVIS343 (finale L5, C1) — réseau coupé mais `navigator.onLine` resté VRAI (iOS/WebKit) et fichier
  // devenu illisible après l'envoi raté (WebKit) : la photo part quand même en file, avec ses octets.
  it('photo — réseau coupé, navigator.onLine vrai, fichier illisible après l’envoi raté : mise en file', async () => {
    const enLigne = Object.getOwnPropertyDescriptor(window.navigator, 'onLine')
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true })
    let envoiTente = false
    const octets = new Uint8Array([1, 2, 3, 4]).buffer
    const photo = {
      name: 'toit.jpg', type: 'image/jpeg',
      arrayBuffer: async () => { if (envoiTente) throw new Error('NotReadableError'); return octets },
    }
    visitesApi.uploadVisitePhoto.mockImplementationOnce(async () => { envoiTente = true; throw erreurReseau() })
    try {
      const res = await envoyerPhotoVisite(7, { slotCode: 'toiture_vue_generale', fichier: photo })
      expect(res.queued).toBe(true)
      const [op] = await binaryOutbox.pending()
      expect(op).toMatchObject({ op_type: BINARY_OPS.PHOTO_VISITE, name: 'toit.jpg', type: 'image/jpeg', size: 4 })
      // L'envoi est parti des octets lus avant lui, jamais du fichier d'origine.
      const envoye = visitesApi.uploadVisitePhoto.mock.calls[0][1].fichier
      expect(envoye).not.toBe(photo)
      expect(new Uint8Array(await envoye.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]))
    } finally {
      if (enLigne) Object.defineProperty(window.navigator, 'onLine', enLigne)
      else delete window.navigator.onLine
    }
  })

  it('photo — refus applicatif : relancé, jamais mis en file', async () => {
    visitesApi.uploadVisitePhoto.mockRejectedValue(erreur400())
    await expect(envoyerPhotoVisite(7, {
      slotCode: 'toiture_vue_generale', fichier: fichier(),
    })).rejects.toBeTruthy()
    expect(await binaryOutbox.count()).toBe(0)
  })
})

/* AVIS20 — hors ligne COMPLET (K12) : la fin de visite (jalons avec GPS,
   qualification, retour terrain, Terminer) part dans LA même file de module,
   dans l'ordre des gestes, avec une clé créée sur l'appareil ; la file survit
   à la fermeture de l'appli et se vide au retour au premier plan. */
describe('AVIS20 — fin de visite hors ligne', () => {
  const GPS = { lat: 33.4589, lng: -7.6528, precision_m: 12 }
  const QUALIF = { temperature: 'chaud', devis: 'convient' }

  beforeEach(async () => {
    vi.clearAllMocks()
    setModuleSender(null)
    await purgeModuleOutboxes()
    await binaryOutbox.clear()
  })

  const toutHorsReseau = () => {
    for (const m of ['demarrerRouteVisite', 'arriverVisite', 'qualifierVisite',
      'updateVisite', 'terminerVisite']) {
      visitesApi[m].mockRejectedValue(erreurReseau())
    }
  }

  const faireLaVisite = async () => [
    await pointerJalon(7, 'demarrer_route', GPS),
    await pointerJalon(7, 'arriver'),
    await enregistrerQualification(7, QUALIF),
    await enregistrerRetourTerrain(7, 'Toit sain, tableau à refaire.'),
    await terminerVisite(7),
  ]

  it('cinq gestes hors réseau ⇒ cinq ops dans l’ordre, clés créées sur l’appareil', async () => {
    toutHorsReseau()
    const res = await faireLaVisite()
    expect(res.every((r) => r.queued)).toBe(true)
    const ops = await getModuleOutbox(MODULE_VISITES).pending()
    expect(ops.map((o) => o.op_type)).toEqual([
      VISITE_OPS.JALON, VISITE_OPS.JALON, VISITE_OPS.QUALIFICATION,
      VISITE_OPS.RETOUR_TERRAIN, VISITE_OPS.TERMINER,
    ])
    expect(ops[0].payload).toEqual({ visite: 7, jalon: 'demarrer_route', gps: GPS })
    // Sans position de l'appareil, aucune clé `gps` (rien d'inventé).
    expect(ops[1].payload).toEqual({ visite: 7, jalon: 'arriver' })
    expect(ops[2].payload).toEqual({ visite: 7, qualification: QUALIF })
    expect(ops[3].payload).toEqual({ visite: 7, retour_terrain: 'Toit sain, tableau à refaire.' })
    expect(ops[4].payload).toEqual({ visite: 7 })
    // Idempotence : la clé de l'op EST celle rendue à l'écran (créée avant l'appel).
    expect(ops.map((o) => o.client_op_id)).toEqual(res.map((r) => r.clientOpId))
    expect(new Set(ops.map((o) => o.client_op_id)).size).toBe(5)
    expect(ops.every((o) => o.target === 7)).toBe(true)
  })

  it('fermeture → réouverture : un NOUVEAU moteur sur le même magasin relit tout, sans perte', async () => {
    toutHorsReseau()
    await faireLaVisite()
    const avant = await getModuleOutbox(MODULE_VISITES).pending()
    // Un magasin NEUF (comme au redémarrage de l'appli) relit la persistance.
    const rouvert = new Outbox({ store: createModuleOutboxStore(MODULE_VISITES) })
    const apres = await rouvert.pending()
    expect(apres).toEqual(avant)
    expect(apres).toHaveLength(5)
  })

  it('en ligne : les actions existantes, GPS seulement quand l’appareil le donne', async () => {
    visitesApi.demarrerRouteVisite.mockResolvedValue({ data: { id: 7 } })
    visitesApi.arriverVisite.mockResolvedValue({ data: { id: 7 } })
    visitesApi.terminerVisite.mockResolvedValue({ data: { id: 7, statut: 'terminee' } })
    await pointerJalon(7, 'demarrer_route', GPS)
    await pointerJalon(7, 'arriver')
    const fin = await terminerVisite('7')
    expect(visitesApi.demarrerRouteVisite).toHaveBeenCalledWith(7, { gps: GPS }, CONFIG_ENVOI_VISITE)
    expect(visitesApi.arriverVisite).toHaveBeenCalledWith(7, undefined, CONFIG_ENVOI_VISITE)
    expect(visitesApi.terminerVisite).toHaveBeenCalledWith('7', CONFIG_ENVOI_VISITE)
    expect(fin).toEqual({ queued: false, data: { id: 7, statut: 'terminee' } })
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
  })

  it('refus applicatif (409 de Terminer) : relancé, jamais mis en file', async () => {
    visitesApi.terminerVisite.mockRejectedValue(Object.assign(new Error('Conflict'), {
      response: { status: 409, data: { manquants: [], message: 'Il manque.' } },
    }))
    await expect(terminerVisite(7)).rejects.toBeTruthy()
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
  })

  it('vidage : la file part au point de synchro, dans l’ordre, puis se vide', async () => {
    toutHorsReseau()
    await faireLaVisite()
    const envoyes = []
    setModuleSender(async (ops) => {
      envoyes.push(...ops.map((o) => o.op_type))
      return { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) }
    })
    await viderFilesVisites()
    expect(envoyes).toEqual([
      VISITE_OPS.JALON, VISITE_OPS.JALON, VISITE_OPS.QUALIFICATION,
      VISITE_OPS.RETOUR_TERRAIN, VISITE_OPS.TERMINER,
    ])
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
  })

  it('op refusée au rejeu (handler serveur absent) : gardée, visible, jamais perdue', async () => {
    toutHorsReseau()
    await terminerVisite(7)
    setModuleSender(async (ops) => ({
      results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'error', error: 'Type inconnu.' })),
    }))
    await viderFilesVisites()
    const ops = await getModuleOutbox(MODULE_VISITES).pending()
    expect(ops).toHaveLength(1)
    expect(ops[0].serverError).toBe('Type inconnu.')
  })

  it('retour au premier plan (`visibilitychange`) et du réseau (`online`) ⇒ vidage', () => {
    const vider = vi.fn()
    const desinstaller = installerVidageAuPremierPlan({ vider, persister: vi.fn() })
    // AVIS71 — l'appli (ré)ouverte vide d'abord ce qui attend.
    expect(vider).toHaveBeenCalledTimes(1)
    const etat = (v) => Object.defineProperty(document, 'visibilityState', {
      configurable: true, get: () => v,
    })
    etat('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(vider).toHaveBeenCalledTimes(2)
    window.dispatchEvent(new Event('online'))
    expect(vider).toHaveBeenCalledTimes(3)
    // Passage à l'arrière-plan : rien n'est envoyé.
    etat('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(vider).toHaveBeenCalledTimes(3)
    desinstaller()
    etat('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(vider).toHaveBeenCalledTimes(3)
  })
})

/* AVIS49 — démarrage à FROID (T1-F1-012, P-AVIS-20) : la page se rouvre EN LIGNE,
   aucune file n'est encore ouverte dans sa mémoire, les ops persistées doivent partir
   au montage — et la page d'une visite doit pouvoir relire SES ops en attente. */
describe('AVIS49 — file vidée à froid, ops en attente relues', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    setModuleSender(null)
    await purgeModuleOutboxes()
    await binaryOutbox.clear()
  })

  // AVIS71 a remplacé la garde `navigator.onLine` (iOS ment dans les deux sens) : le
  // vidage part à chaque installation ; sans réseau il échoue et les ops restent en file.
  it('installation ⇒ un vidage immédiat, sans consulter navigator.onLine', () => {
    const vider = vi.fn()
    const enLigne = Object.getOwnPropertyDescriptor(window.navigator, 'onLine')
    try {
      const desinstaller = installerVidageAuPremierPlan({ vider, persister: vi.fn() })
      expect(vider).toHaveBeenCalledTimes(1)
      desinstaller()
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
      installerVidageAuPremierPlan({ vider, persister: vi.fn() })()
      expect(vider).toHaveBeenCalledTimes(2)
    } finally {
      if (enLigne) Object.defineProperty(window.navigator, 'onLine', enLigne)
      else delete window.navigator.onLine
    }
  })

  it('page rouverte en ligne : les ops persistées partent au montage', async () => {
    visitesApi.patchVisiteMesures.mockRejectedValue(erreurReseau())
    visitesApi.terminerVisite.mockRejectedValue(erreurReseau())
    await enregistrerMesures(49, 'toiture', { pente_deg: 15 })
    await terminerVisite(49)
    oublierFilesModules() // fermer → rouvrir : mémoire de la page vidée, magasin intact
    const envoyes = []
    setModuleSender(async (ops) => {
      envoyes.push(...ops.map((o) => o.op_type))
      return { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) }
    })
    const desinstaller = installerVidageAuPremierPlan()
    await vi.waitFor(() => expect(envoyes).toEqual([VISITE_OPS.MESURES, VISITE_OPS.TERMINER]))
    desinstaller()
    oublierFilesModules()
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
  })

  it('opsEnAttente(49) ne rend que les ops de la visite 49, état serveur compris', async () => {
    visitesApi.updateVisite.mockRejectedValue(erreurReseau())
    visitesApi.terminerVisite.mockRejectedValue(erreurReseau())
    const r49 = await enregistrerRetourTerrain(49, 'Toit sain.')
    await enregistrerRetourTerrain(50, 'Autre visite.')
    const t49 = await terminerVisite('49')
    await getModuleOutbox(MODULE_VISITES).store.update((cur) => cur.map((o) => (
      o.client_op_id === t49.clientOpId ? { ...o, serverError: 'Il manque.' } : o)))
    oublierFilesModules() // relu à froid aussi
    expect(await opsEnAttente(49)).toEqual([
      {
        clientOpId: r49.clientOpId,
        opType: VISITE_OPS.RETOUR_TERRAIN,
        payload: { visite: 49, retour_terrain: 'Toit sain.' },
        serverError: null,
      },
      {
        clientOpId: t49.clientOpId,
        opType: VISITE_OPS.TERMINER,
        payload: { visite: 49 },
        serverError: 'Il manque.',
      },
    ])
    expect(await opsEnAttente('50')).toHaveLength(1)
    expect(await opsEnAttente(51)).toEqual([])
  })
})

/* AVIS301 — un envoi SANS réponse finale (délai dépassé, passerelle 502/503/504) part en
   file avec UN seul message, celui de l'écran : l'appel est marqué pour que
   l'intercepteur global ne toaste ni « connexion expirée » ni l'erreur de passerelle. */
describe('AVIS301 — envoi expiré ou passerelle : en file, un seul message', () => {
  const MARQUE = expect.objectContaining({ silencieuxExpiration: true, suppressErrorToast: true })
  const expire = () => Object.assign(new Error('timeout of 20000ms exceeded'), {
    code: 'ECONNABORTED', response: undefined,
  })
  const passerelle = (status) => Object.assign(new Error(`HTTP ${status}`), {
    response: { status, data: '<html>Bad Gateway</html>' },
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    await purgeModuleOutboxes()
  })

  for (const [cas, erreur] of [['504', () => passerelle(504)], ['ECONNABORTED', expire]]) {
    it(`retour terrain sur ${cas} ⇒ en file, appel parti silencieux`, async () => {
      visitesApi.updateVisite.mockRejectedValue(erreur())
      const res = await enregistrerRetourTerrain(7, 'Toit sain.')
      expect(res.queued).toBe(true)
      expect(visitesApi.updateVisite).toHaveBeenCalledWith(7, { retour_terrain: 'Toit sain.' }, MARQUE)
      const ops = await getModuleOutbox(MODULE_VISITES).pending()
      expect(ops.map((o) => [o.client_op_id, o.op_type])).toEqual([
        [res.clientOpId, VISITE_OPS.RETOUR_TERRAIN]])
    })
  }

  it('chaque envoi de fin de visite part marqué (mesures, jalon, qualification, terminer)', async () => {
    for (const m of ['patchVisiteMesures', 'arriverVisite', 'qualifierVisite', 'terminerVisite']) {
      visitesApi[m].mockRejectedValue(passerelle(502))
    }
    const res = [
      await enregistrerMesures(7, 'toiture', { pente_deg: 15 }),
      await pointerJalon(7, 'arriver'),
      await enregistrerQualification(7, { temperature: 'chaud' }),
      await terminerVisite(7),
    ]
    expect(res.every((r) => r.queued)).toBe(true)
    expect(visitesApi.patchVisiteMesures).toHaveBeenCalledWith(7, 'toiture', { pente_deg: 15 }, MARQUE)
    expect(visitesApi.arriverVisite).toHaveBeenCalledWith(7, undefined, MARQUE)
    expect(visitesApi.qualifierVisite).toHaveBeenCalledWith(7, { temperature: 'chaud' }, MARQUE)
    expect(visitesApi.terminerVisite).toHaveBeenCalledWith(7, MARQUE)
  })

  it('erreur applicative 400 : relancée ET montrée (toast), jamais en file', async () => {
    visitesApi.updateVisite.mockRejectedValue(Object.assign(new Error('Bad'), {
      response: { status: 400, data: { detail: 'Visite déjà terminée.' } },
    }))
    await expect(enregistrerRetourTerrain(7, 'x')).rejects.toBeTruthy()
    expect(await getModuleOutbox(MODULE_VISITES).pending()).toHaveLength(0)
    expect(toastError).toHaveBeenCalledWith('Visite déjà terminée.')
  })
})

/* AVIS21 — état de synchro PAR ÉLÉMENT, lu dans la file persistée. */
describe('AVIS21 — état de synchro par élément', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    setModuleSender(null)
    await purgeModuleOutboxes()
    await binaryOutbox.clear()
  })

  it('op en file ⇒ « appareil » ; refusée ⇒ « echec » ; retirée ⇒ « envoye »', async () => {
    visitesApi.terminerVisite.mockRejectedValue(erreurReseau())
    const { clientOpId } = await terminerVisite(7)
    expect(await etatSynchro(clientOpId)).toBe('appareil')

    setModuleSender(async (ops) => ({
      results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'error', error: 'Refus.' })),
    }))
    await viderFilesVisites()
    expect(await etatSynchro(clientOpId)).toBe('echec')

    setModuleSender(async (ops) => ({
      results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })),
    }))
    await viderFilesVisites()
    expect(await etatSynchro(clientOpId)).toBe('envoye')
  })

  it('une photo en file binaire est aussi « sur l’appareil »', async () => {
    visitesApi.uploadVisitePhoto.mockRejectedValue(erreurReseau())
    const { clientOpId } = await envoyerPhotoVisite(7, {
      slotCode: 'toiture_vue_generale', fichier: fichier(),
    })
    expect(await etatSynchro(clientOpId)).toBe('appareil')
  })

  it('libellés en TEXTE (jamais la couleur seule)', () => {
    expect(LIBELLE_SYNCHRO).toEqual({
      envoi: 'Envoi en cours',
      appareil: 'Enregistré sur l’appareil',
      envoye: 'Envoyé',
      echec: 'Échec',
    })
  })

  it('le composant dit l’état et propose « Réessayer » en échec', async () => {
    const reessayer = vi.fn()
    render(<EtatSynchro libelle="Mesures" etat="echec" onReessayer={reessayer} />)
    expect(screen.getByTestId('etat-synchro')).toHaveTextContent('Mesures : Échec')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(reessayer).toHaveBeenCalledTimes(1)
  })

  it('le composant relit la file : « Enregistré sur l’appareil » pour une op en attente', async () => {
    visitesApi.terminerVisite.mockRejectedValue(erreurReseau())
    const { clientOpId } = await terminerVisite(7)
    render(<EtatSynchro libelle="Terminer" clientOpId={clientOpId} />)
    expect(await screen.findByText('Terminer : Enregistré sur l’appareil')).toBeInTheDocument()
  })
})

/* AVIS71 — hors ligne fiable sur iPhone : stockage persistant, vraie sonde
   réseau, vidage sans `navigator.onLine`, brouillons du texte, compteur. */
describe('AVIS71 — hors ligne fiable sur iPhone', () => {
  const etatVisible = (v) => Object.defineProperty(document, 'visibilityState', {
    configurable: true, get: () => v,
  })
  const enLigneNavigateur = (v) => Object.defineProperty(navigator, 'onLine', {
    configurable: true, get: () => v,
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    setModuleSender(null)
    await purgeModuleOutboxes()
    await binaryOutbox.clear()
    localStorage.clear()
    _oublierPersistance()
    enLigneNavigateur(true)
  })

  it('demande UNE fois un stockage persistant ; ne lève jamais', async () => {
    const storage = { persisted: vi.fn(async () => false), persist: vi.fn(async () => true) }
    expect(await demanderStockagePersistant(storage)).toBe(true)
    expect(await demanderStockagePersistant(storage)).toBe(true)
    expect(storage.persist).toHaveBeenCalledTimes(1)
    _oublierPersistance()
    expect(await demanderStockagePersistant({ persist: () => { throw new Error('x') } })).toBe(false)
    _oublierPersistance()
    expect(await demanderStockagePersistant(undefined)).toBe(false)
  })

  it('l’installation du vidage demande le stockage persistant', () => {
    const persister = vi.fn()
    const desinstaller = installerVidageAuPremierPlan({ vider: vi.fn(), persister })
    expect(persister).toHaveBeenCalledTimes(1)
    desinstaller()
  })

  it('sonde : toute réponse HTTP = réseau présent ; échec du transport = absent', async () => {
    const repond = vi.fn(async () => ({ status: 401 }))
    expect(await sondeReseau({ fetchImpl: repond })).toBe(true)
    expect(repond.mock.calls[0][0]).toContain(URL_SONDE)
    expect(repond.mock.calls[0][1]).toMatchObject({ cache: 'no-store' })
    expect(await sondeReseau({ fetchImpl: async () => { throw new TypeError('Load failed') } })).toBe(false)
  })

  it('bandeau général : « Hors ligne » seulement après une vraie requête ratée (jamais sur navigator.onLine seul)', async () => {
    publierEtatReseau(true)
    enLigneNavigateur(false)
    let reseau = true
    render(<OfflineBanner sonde={async () => reseau} />)
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    expect(screen.queryByText(/Hors ligne/)).toBeNull()
    reseau = false
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    expect(await screen.findByText(/Hors ligne/)).toBeInTheDocument()
    reseau = true
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(screen.queryByText(/Hors ligne/)).toBeNull()
  })

  it('un seul « Hors ligne » à l’écran : le bandeau général, jamais celui de la file en plus', async () => {
    publierEtatReseau(true)
    enLigneNavigateur(true)
    const coupe = async () => false
    render(<><OfflineBanner sonde={coupe} /><EtatFileVisites sonde={coupe} /></>)
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    await vi.waitFor(() => expect(screen.getAllByText(/Hors ligne/)).toHaveLength(1))
    publierEtatReseau(true)
  })

  it('sonde : un délai dépassé vaut « absent »', async () => {
    const pendu = (url, { signal }) => new Promise((_, rejeter) => {
      signal.addEventListener('abort', () => rejeter(new Error('abort')))
    })
    expect(await sondeReseau({ fetchImpl: pendu, delaiMs: 10 })).toBe(false)
  })

  it('iPhone dit « hors ligne » à tort : le retour au premier plan vide QUAND MÊME', () => {
    enLigneNavigateur(false)
    const vider = vi.fn()
    const desinstaller = installerVidageAuPremierPlan({ vider, persister: vi.fn() })
    etatVisible('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pageshow'))
    expect(vider).toHaveBeenCalledTimes(3) // ouverture + premier plan + pageshow
    desinstaller()
  })

  it('brouillon : gardé à chaque frappe, relu après fermeture, effacé après envoi', () => {
    expect(lireBrouillon('retour:7')).toBeNull()
    ecrireBrouillon('retour:7', 'Toiture ')
    ecrireBrouillon('retour:7', 'Toiture en bon état')
    // « Fermeture de l'appli » : rien en mémoire, seul le stockage local reste.
    expect(lireBrouillon('retour:7')).toBe('Toiture en bon état')
    expect(lireBrouillon('retour:8')).toBeNull()
    effacerBrouillon('retour:7')
    expect(lireBrouillon('retour:7')).toBeNull()
  })

  it('phrases en langage d’action, jamais la couleur seule', () => {
    expect(phraseFileVisites({ enAttente: 0, echecs: 0, enLigne: true })).toBeNull()
    expect(phraseFileVisites({ enAttente: 2, enLigne: true }))
      .toMatchObject({ cle: 'attente', texte: '2 en attente d’envoi', action: 'Envoyer maintenant' })
    expect(phraseFileVisites({ enAttente: 1, enLigne: false }).texte)
      .toBe('1 élément enregistré sur l’appareil — envoi au retour du réseau')
    // Rien en attente : le bandeau général dit seul « Hors ligne ».
    expect(phraseFileVisites({ enAttente: 0, enLigne: false })).toBeNull()
    expect(phraseFileVisites({ enAttente: 3, echecs: 1, enLigne: true }))
      .toMatchObject({ cle: 'echec', action: 'Réessayer' })
  })

  it('mode avion → fermeture → reprise : rien perdu, la file se vide au retour', async () => {
    // Mode avion : quatre gestes, tous en file.
    visitesApi.arriverVisite.mockRejectedValue(erreurReseau())
    visitesApi.updateVisite.mockRejectedValue(erreurReseau())
    visitesApi.qualifierVisite.mockRejectedValue(erreurReseau())
    visitesApi.terminerVisite.mockRejectedValue(erreurReseau())
    visitesApi.uploadVisitePhoto.mockRejectedValue(erreurReseau())
    await pointerJalon(7, 'arriver')
    await envoyerPhotoVisite(7, { slotCode: 'toiture_vue_generale', fichier: fichier() })
    await enregistrerRetourTerrain(7, 'RAS')
    await enregistrerQualification(7, { temperature: 'chaud' })
    await terminerVisite(7)
    expect(await compterFileVisites()).toEqual({ enAttente: 5, echecs: 0 })

    // Fermeture de l'appli : un NOUVEAU moteur sur le même magasin relit tout.
    const relu = new Outbox({ store: createModuleOutboxStore(MODULE_VISITES), sender: async () => ({ results: [] }) })
    expect((await relu.pending()).map((o) => o.op_type)).toEqual([
      VISITE_OPS.JALON, VISITE_OPS.RETOUR_TERRAIN, VISITE_OPS.QUALIFICATION, VISITE_OPS.TERMINER,
    ])

    // Reprise : l'appli revient au premier plan, le réseau répond.
    const recus = []
    setModuleSender(async (ops) => {
      recus.push(...ops.map((o) => o.op_type))
      return { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) }
    })
    await viderFilesVisites()
    expect(recus).toEqual([
      VISITE_OPS.JALON, VISITE_OPS.RETOUR_TERRAIN, VISITE_OPS.QUALIFICATION, VISITE_OPS.TERMINER,
    ])
    const { enAttente } = await compterFileVisites()
    expect(enAttente).toBeLessThanOrEqual(1) // reste au plus la photo (envoi binaire hors de ce test)
  })

  it('en-tête : « N en attente » + Envoyer maintenant ; « Hors ligne » seulement si la sonde échoue', async () => {
    visitesApi.terminerVisite.mockRejectedValue(erreurReseau())
    await terminerVisite(7)
    const sonde = vi.fn(async () => true)
    const { unmount } = render(<EtatFileVisites sonde={sonde} />)
    expect(await screen.findByText('1 en attente d’envoi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Envoyer maintenant' })).toBeInTheDocument()
    unmount()

    const sondeKo = vi.fn(async () => false)
    render(<EtatFileVisites sonde={sondeKo} />)
    expect(await screen.findByText(/1 élément enregistré sur l’appareil — envoi au retour du réseau/)).toBeInTheDocument()
  })

  it('en-tête : rien à dire ⇒ rien affiché, même si navigator.onLine ment', async () => {
    enLigneNavigateur(false)
    const sonde = vi.fn(async () => true)
    render(<EtatFileVisites sonde={sonde} />)
    window.dispatchEvent(new Event('offline'))
    await vi.waitFor(() => expect(sonde).toHaveBeenCalled())
    expect(screen.queryByTestId('etat-file-visites')).toBeNull()
  })
})

// AVPH1 — cadrage par emplacement et emplacement suivant manquant (cadragePhoto.js).

const categories = [
  { categorie: 'toiture', slots: [
    { code: 'toiture_vue_generale', libelle: 'Vue générale du toit', requis: true, etat: 'ok' },
    { code: 'toiture_obstacles', libelle: 'Obstacles et ombrages', requis: true, etat: 'manquant' },
  ] },
  { categorie: 'tableau', slots: [
    { code: 'tableau_ouvert', libelle: 'Tableau ouvert', requis: true, etat: 'a_refaire' },
    { code: 'cheminement_parcours', libelle: 'Parcours', requis: false, etat: 'manquant' },
  ] },
]

describe('cadragePhoto — AVPH1', () => {
  it('exemples demandés : compteur, tableau, mètre sur le chevron ; générique sinon', () => {
    expect(cadragePourEmplacement('comptage_plaque')).toBe('Compteur en gros plan, chiffres lisibles.')
    expect(cadragePourEmplacement('tableau_ouvert')).toBe('Tableau ouvert, étiquettes et calibres lisibles.')
    expect(cadragePourEmplacement('toiture_structure_dessous')).toBe('Mètre visible sur le chevron ou la panne.')
    expect(cadragePourEmplacement('inconnu')).toBe(CADRAGE_GENERIQUE)
  })

  it('suivant = prochain requis manquant ou à refaire, autre catégorie comprise', () => {
    expect(emplacementSuivantManquant(categories, 'toiture_obstacles'))
      .toEqual({ categorie: 'tableau', code: 'tableau_ouvert', libelle: 'Tableau ouvert' })
  })

  it('reprend au début, saute les OK et les optionnels, jamais l’emplacement courant', () => {
    expect(emplacementSuivantManquant(categories, 'tableau_ouvert'))
      .toEqual({ categorie: 'toiture', code: 'toiture_obstacles', libelle: 'Obstacles et ombrages' })
  })

  it('plus rien de requis à prendre ⇒ null', () => {
    const seul = [{ categorie: 'toiture', slots: [
      { code: 'a', libelle: 'A', requis: true, etat: 'manquant' },
      { code: 'b', libelle: 'B', requis: true, etat: 'ok' },
    ] }]
    expect(emplacementSuivantManquant(seul, 'a')).toBeNull()
  })
})
