import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { act, renderHook, waitFor } from '@testing-library/react'
import { fallbackPerKwc } from '@rooflib/productionEngine'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import api from '../../../api/axios'
import calepinageApi from '../../../api/calepinageApi'
import {
  productionAtelierDepuisChiffrage, adresseSansDoublon, MESSAGE_ACCES_REFUSE,
  ZOOM_MAX_CADRAGE_ATELIER, hauteurCouverteParTiroir,
  useAtelierBoot, imageryDesReglages, // ACAL1421
  demanderPlanSurfaceDepuis, // J1
  pousserAffectationAtelier, // L66R-G1-02
} from './useAtelierBoot'
import ventesApi from '../../../api/ventesApi'
import { detailAvecUnPan } from '../../../test/detailAvecUnPan'
import { useResolutionDevis, RAISON_LECTURE_SEULE_DROIT } from './useResolutionDevis'
import { reglagesAtelierDesParametres, httpMessage } from './contexteAtelier' // ACAL1754
import { useReprisesBrouillon } from './useAtelierAnnexes'
import { appliquerSectionEcrite } from '../useDocumentCalepinage'
import { publierResultat } from './resultatPartage'
import { ZOOM_MAX_CARTE_ATELIER } from '@roofpro/vueFermetureToit' // ACAL1422
import { resolveImageryProvider } from '@rooflib/roofConfig' // ACAL1754 — le résolveur de la carte, lu tel quel

// ACAL1421 — le boot réel du hook, réseau et constructeur doublés (les charges servies viennent des contrats).
const { initRoofToolPro8 } = vi.hoisted(() => ({ initRoofToolPro8: vi.fn() }))
vi.mock('@roofbuilder', () => ({ initRoofToolPro8 }))
vi.mock('../../../api/axios', () => ({ default: { get: vi.fn() } }))
const rechargerSansGardeMock = vi.hoisted(() => vi.fn()) // jsdom ne recharge pas : on observe l'appel
vi.mock('../../../ui/useDirtyGuard', async (original) => ({ ...(await original()), rechargerSansGarde: rechargerSansGardeMock }))
vi.mock('../../../api/calepinageApi', () => ({ default: { parametres: { get: vi.fn() }, calepinages: {} } }))
vi.mock('../../../api/crmApi', () => ({ default: { getRoofFootprint: vi.fn(() => Promise.resolve({ data: {} })) } }))

/* ACAL994 — la production de l'atelier ERP vient du bloc `chiffrage` servi par design-context
   (ACAL993) quand il est servi ; sinon le repli de table, étiqueté « estimation ». Les valeurs
   viennent de l'exemple COMMITTÉ du contrat, jamais d'une charge utile écrite à la main. */
const CTX = exempleContrat('calepinage', 'calepinage_design_context')
const CHIFFRAGE = CTX.chiffrage
const CFG = { panels: 100 }

describe('productionAtelierDepuisChiffrage (ACAL994)', () => {
  it('chiffrage servi ⇒ kWc × production par kWc = la production servie par le serveur', () => {
    const parKwc = productionAtelierDepuisChiffrage(CHIFFRAGE)(CFG)
    expect(CHIFFRAGE.production_annuelle_kwh.etat).toBe('servi')
    expect(parKwc.annualKwh * CHIFFRAGE.kwc.valeur)
      .toBeCloseTo(CHIFFRAGE.production_annuelle_kwh.valeur, 6)
    expect(parKwc.monthlyKwh).toHaveLength(12)
    expect(parKwc.monthlyKwh.reduce((a, b) => a + b, 0)).toBeCloseTo(parKwc.annualKwh, 6)
    // Valeur NAVIGATEUR tant que rien n'est enregistré : la source reste « estimation ».
    expect(parKwc.source).toBe('estimate')
  })

  it('non servi ⇒ le repli de table, jamais le chiffre du serveur', () => {
    const repli = fallbackPerKwc().annualKwh
    for (const etat of ['non_servi', 'indisponible']) {
      const bloc = { ...CHIFFRAGE, production_annuelle_kwh: { ...CHIFFRAGE.production_annuelle_kwh, etat } }
      expect(productionAtelierDepuisChiffrage(bloc)(CFG).annualKwh).toBe(repli)
    }
  })

  it('aucun chiffrage ou kWc non servi ⇒ le repli de table', () => {
    const repli = fallbackPerKwc().annualKwh
    expect(productionAtelierDepuisChiffrage(undefined)(CFG).annualKwh).toBe(repli)
    expect(productionAtelierDepuisChiffrage(null)(CFG).annualKwh).toBe(repli)
    const sansKwc = { ...CHIFFRAGE, kwc: { ...CHIFFRAGE.kwc, etat: 'non_servi' } }
    expect(productionAtelierDepuisChiffrage(sansKwc)(CFG).annualKwh).toBe(repli)
  })
})

describe('ACAL1421 — `imagery` passé à initRoofToolPro8', () => {
  it('boot d’un lead : le pays réglé par la société part en `imagery` (aucune seconde lecture des réglages)', async () => {
    const LEAD = exempleContrat('crm', 'lead')
    api.get.mockImplementation((url) => Promise.resolve(
      url === '/ventes/roof-config/' ? { data: { available: true, maptilerKey: 'K' } } : { data: LEAD }))
    calepinageApi.parametres.get.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    window.__taqinorRoofBooted = false
    const rien = () => {}
    const ctx = {
      cibleId: '7', leadId: '7', estCalepinage: false, builderApi: { current: null }, reducedMotion: false,
      setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
      setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
      setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
    }
    try {
      renderHook(() => useAtelierBoot(ctx))
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
      const pays = exempleContrat('calepinage', 'parametres_calepinage').imagerie.pays
      expect(initRoofToolPro8.mock.calls[0][0].imagery).toEqual({ pays })
      expect(calepinageApi.parametres.get).toHaveBeenCalledTimes(1)
    } finally {
      window.__taqinorRoofBooted = false
    }
  })

  // Le boot d'un CALEPINAGE (poursuivreBootCalepinage) passe aussi le pays réglé par la société à la carte.
  it('boot d’un calepinage : le pays réglé par la société part en `imagery`', async () => {
    initRoofToolPro8.mockClear()
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: { ...CTX, carte: { available: true, maptilerKey: 'K' } } }))
    calepinageApi.calepinages.modulesDisponibles = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.calepinages.brouillon = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.parametres.get.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    window.__taqinorRoofBooted = false
    const rien = () => {}
    try {
      renderHook(() => useAtelierBoot({
        cibleId: '2046', calepinageId: 2046, estCalepinage: true, builderApi: { current: null }, reducedMotion: false,
        setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
        setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
        setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
      }))
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
      const pays = exempleContrat('calepinage', 'parametres_calepinage').imagerie.pays
      expect(initRoofToolPro8.mock.calls[0][0].imagery).toEqual({ pays })
    } finally {
      window.__taqinorRoofBooted = false
    }
  })

  // E10 — un appel du catalogue INTERROMPU (requête annulée) n'est pas un échec : pas de bandeau « indisponible ».
  // Seul un vrai échec (refus servi, réseau sans réponse après relance) le pose.
  it('catalogue des modules : requête annulée ⇒ aucun bandeau ; refus servi ⇒ bandeau posé', async () => {
    const rien = () => {}
    const demarrer = async (rejet) => {
      initRoofToolPro8.mockClear()
      calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: { ...CTX, carte: { available: true, maptilerKey: 'K' } } }))
      calepinageApi.calepinages.modulesDisponibles = vi.fn(() => Promise.reject(rejet))
      calepinageApi.calepinages.brouillon = vi.fn(() => Promise.resolve({ data: null }))
      calepinageApi.parametres.get.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
      window.__taqinorRoofBooted = false
      const setCatalogueIndisponible = vi.fn()
      renderHook(() => useAtelierBoot({
        cibleId: '2046', calepinageId: 2046, estCalepinage: true, builderApi: { current: null }, reducedMotion: false,
        setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
        setCatalogueIndisponible, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
        setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
      }))
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
      window.__taqinorRoofBooted = false
      return setCatalogueIndisponible
    }
    const annule = await demarrer({ code: 'ERR_CANCELED', name: 'CanceledError', message: 'canceled' })
    expect(annule).not.toHaveBeenCalled()
    const refuse = await demarrer({ response: { status: 403 } })
    expect(refuse).toHaveBeenCalledWith(true)
  })

  it('société muette (réglages illisibles ou sans pays) : AUCUN contexte, le fond satellite historique ne change pas', () => {
    expect(imageryDesReglages(null)).toBeUndefined()
    expect(imageryDesReglages({ pays: null })).toBeUndefined()
    expect(imageryDesReglages({ pays: '' })).toBeUndefined()
    expect(imageryDesReglages({ pays: 'fr' })).toEqual({ pays: 'fr' })
  })

  // ACAL1754 — le fournisseur CHOISI par la société passe à la carte (avec les fournisseurs admis et la mention
  // légale saisie) : la carte prend le sien, pas le premier disponible. Mutant : ne passer que `pays` ⇒ maptiler.
  it('le fournisseur choisi, les fournisseurs admis et l’attribution passent ; la carte prend le choisi', () => {
    const section = exempleContrat('calepinage', 'site_imagerie').imagerie
    const reglages = reglagesAtelierDesParametres({ imagerie: section })
    expect(imageryDesReglages(reglages)).toEqual({
      pays: section.pays,
      fournisseur_imagerie: section.fournisseur_imagerie,
      fournisseurs_autorises: section.fournisseurs_autorises,
      attribution: section.attribution,
    })
    const choisiMapbox = reglagesAtelierDesParametres({ imagerie: { pays: 'ma', fournisseur_imagerie: 'mapbox', fournisseurs_autorises: [] } })
    const fournisseur = resolveImageryProvider(imageryDesReglages(choisiMapbox), { maptilerKey: 'K', mapboxToken: 'T' })
    expect(fournisseur?.id).toBe('mapbox')
    // Section déclarée sans valeur : aucun contexte (comportement historique).
    const vide = exempleContrat('calepinage', 'site_imagerie', 'exemple_section_declaree_sans_valeur').imagerie
    expect(imageryDesReglages(reglagesAtelierDesParametres({ imagerie: vide }))).toBeUndefined()
  })

  // ACAL1754 (CI) — le builder reçoit la clé `imagerie` SEULEMENT quand un vrai réglage d'imagerie existe ; un pays
  // seul laisse `reglagesAtelier` comme avant (pas de clé), et le contexte vient alors de `pays`.
  it('pays seul : aucune clé `imagerie` ; un réglage d’imagerie présent : la clé porte pays + les clés réglées', () => {
    const paysSeul = reglagesAtelierDesParametres({ imagerie: { pays: 'ma' } })
    expect('imagerie' in paysSeul).toBe(false)
    expect(imageryDesReglages(paysSeul)).toEqual({ pays: 'ma' })
    const present = reglagesAtelierDesParametres({ imagerie: { pays: 'ma', attribution: '© Société' } })
    expect(present.imagerie).toEqual({ pays: 'ma', attribution: '© Société' })
    expect(imageryDesReglages(present)).toEqual({ pays: 'ma', attribution: '© Société' })
  })

  // ACAL1754 (correctif) — une société qui n'a réglé que l'attribution ou les fournisseurs admis n'a PAS de pays :
  // aucun contexte (un contexte sans pays changerait le fond de carte) ; avec le pays, `pays` reste dans le contexte.
  it('attribution ou fournisseurs admis SANS pays : aucun contexte ; avec pays, pays est gardé', () => {
    const seule = reglagesAtelierDesParametres({ imagerie: { attribution: '© Société' } })
    expect(imageryDesReglages(seule)).toBeUndefined()
    const admis = reglagesAtelierDesParametres({ imagerie: { fournisseurs_autorises: ['mapbox'] } })
    expect(imageryDesReglages(admis)).toBeUndefined()
    const avecPays = reglagesAtelierDesParametres({ imagerie: { pays: 'ma', attribution: '© Société' } })
    expect(imageryDesReglages(avecPays)).toEqual({ pays: 'ma', attribution: '© Société' })
  })

  // ACAL1754 (lot 34) — le hook MONTÉ : `GET parametres/` sert la section imagerie du contrat `site_imagerie`
  // (fournisseur choisi, fournisseurs admis, attribution) ; les deux boots (lead, calepinage) la passent à la carte,
  // et une seule lecture des réglages a lieu (ACAL1421). Mutant : ne passer que `{ pays }` ⇒ rouge.
  it('ACAL1754 — boots lead et calepinage : le fournisseur choisi, les admis et l’attribution partent à initRoofToolPro8', async () => {
    const section = exempleContrat('calepinage', 'site_imagerie').imagerie
    const attendu = {
      pays: section.pays, fournisseur_imagerie: section.fournisseur_imagerie,
      fournisseurs_autorises: section.fournisseurs_autorises, attribution: section.attribution,
    }
    const rien = () => {}
    const setters = {
      setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
      setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
      setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
    }
    const LEAD = exempleContrat('crm', 'lead')
    api.get.mockImplementation((url) => Promise.resolve(
      url === '/ventes/roof-config/' ? { data: { available: true, maptilerKey: 'K' } } : { data: LEAD }))
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: { ...CTX, carte: { available: true, maptilerKey: 'K' } } }))
    calepinageApi.calepinages.modulesDisponibles = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.calepinages.brouillon = vi.fn(() => Promise.resolve({ data: null }))
    const boots = [
      { cibleId: '7', leadId: '7', estCalepinage: false },
      { cibleId: '2046', calepinageId: 2046, estCalepinage: true },
    ]
    for (const boot of boots) {
      initRoofToolPro8.mockClear()
      calepinageApi.parametres.get.mockReset()
      calepinageApi.parametres.get.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'parametres_calepinage'), imagerie: section } })
      window.__taqinorRoofBooted = false
      try {
        renderHook(() => useAtelierBoot({ ...boot, builderApi: { current: null }, reducedMotion: false, ...setters }))
        await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
        expect(initRoofToolPro8.mock.calls[0][0].imagery).toEqual(attendu)
        expect(calepinageApi.parametres.get).toHaveBeenCalledTimes(1)
      } finally {
        window.__taqinorRoofBooted = false
      }
    }
  })
})

describe('R2-03 / R2-20', () => {
  it('la ville déjà portée par l’adresse n’est pas répétée', () => {
    expect(adresseSansDoublon('Quartier Founty, Agadir', 'Agadir')).toBe('Quartier Founty, Agadir')
    expect(adresseSansDoublon('Quartier Founty, agadir', 'Agadir ')).toBe('Quartier Founty, agadir')
    expect(adresseSansDoublon('12 rue des Oliviers', 'Casablanca')).toBe('12 rue des Oliviers, Casablanca')
    expect(adresseSansDoublon('', 'Casablanca')).toBe('Casablanca')
    expect(adresseSansDoublon(null, null)).toBe('')
  })

  it('un 403 dit le refus de droit, jamais « introuvable — réessayez »', () => {
    expect(MESSAGE_ACCES_REFUSE).toBe('Vous n’avez pas accès à ce calepinage.')
  })

  // Lot 22 — règle du fondateur : un refus ou une panne se lit en mots, jamais avec un numéro d'erreur.
  it('httpMessage : un 5xx et un code inattendu disent quoi faire, sans chiffre', () => {
    for (const code of [500, 502, 418]) expect(httpMessage(code, {})).not.toMatch(/\d/)
    expect(httpMessage(502, {})).toBe('Le serveur ne répond pas pour le moment : réessayez dans un instant.')
    expect(httpMessage(418, {})).toBe('Le devis n’a pas pu être créé : réessayez dans un instant.')
  })

  // R105-10 — une session expirée se dit, sans parler d’un devis ni d’un numéro.
  it('httpMessage : un 401 dit la session expirée et le travail gardé', () => {
    expect(httpMessage(401, { detail: 'Token is invalid or expired' }))
      .toBe('Votre session a expiré : reconnectez-vous, votre travail est gardé.')
  })

  it('boot d’un calepinage : la ligne d’état d’un 404 ou d’un 500 ne porte aucun numéro', async () => {
    const rien = () => {}
    for (const [code, phrase] of [[404, 'Calepinage introuvable.'], [500, 'Impossible de charger le calepinage — réessayez.']]) {
      calepinageApi.calepinages.designContext = vi.fn(() => Promise.reject({ response: { status: code } }))
      const setStatus = vi.fn()
      renderHook(() => useAtelierBoot({
        cibleId: '2046', calepinageId: 2046, estCalepinage: true, builderApi: { current: null }, reducedMotion: false,
        setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
        setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
        setLoadError: rien, setStatus, setSceneHydratee: rien, setRepereErreur: rien,
      }))
      await waitFor(() => expect(setStatus).toHaveBeenCalledWith(phrase))
      expect(setStatus.mock.calls.flat().join(' ')).not.toMatch(/\d/)
    }
  })
})

describe('F6 — cadrage du toit par l’atelier ERP', () => {
  // Avant : 22, alors que la carte de l'atelier monte à 24 (ACAL1422) — le toit était cadré à 24 à la fermeture du tracé,
  // puis à 22 au passage d'étape. Le plafond de cadrage EST maintenant celui de la carte (une seule source), 24.
  it('plafond de zoom de l’atelier : 24, le même que celui de la carte (le site public garde 19)', () => {
    expect(ZOOM_MAX_CADRAGE_ATELIER).toBe(24)
    expect(ZOOM_MAX_CADRAGE_ATELIER).toBe(ZOOM_MAX_CARTE_ATELIER)
  })
  it('H1 — tablette : le tiroir couvre le bas de la carte, les pixels couverts sont mesurés', () => {
    const boite = (top, bottom) => ({ getBoundingClientRect: () => ({ top, bottom }) })
    const racine = (tiroir) => ({
      getElementById: (id) => (id === 'rp9-map' ? boite(64, 820) : null),
      querySelector: () => tiroir,
    })
    expect(hauteurCouverteParTiroir(racine(boite(540, 820)))).toBe(280)
    expect(hauteurCouverteParTiroir(racine(null)), 'bureau : aucun tiroir').toBe(0)
    expect(hauteurCouverteParTiroir(null)).toBe(0)
  })

  // ACAL1422 (reprise 2) — le chemin RÉEL : `onHydrationTerminee` (appelé au `load` de la carte, APRÈS `onApiReady`, donc après
  // le premier cadrage de la coque) cadrait SANS marges : le toit passait sous le panneau et la caméra perdait les marges que
  // `cadrerALaFermeture` et la bulle du glissé relisent. Vrai `useAtelierBoot` (mode calepinage), constructeur et réseau doublés.
  it('ACAL1422 — hydratation terminée : le toit est cadré dans la zone libre (marges mesurées de la coque), jamais sans marges', async () => {
    const racine = (rect) => ({ getBoundingClientRect: () => rect, closest: () => null })
    const carte = { top: 0, bottom: 900, left: 0, right: 1440, width: 1440, height: 900 }
    const boites = {
      '#rp9-map': carte,
      '[data-testid="cal-barre-projet"]': { ...carte, bottom: 72 },
      '[data-testid="cal-rail-etapes"]': { ...carte, right: 92, width: 76, height: 700 },
      '#rp9-studio-inspecteur:not([data-tiroir="1"])': { ...carte, left: 1040 },
      '[data-testid="cal-barre-outils-carte"]': { ...carte, top: 816 },
    }
    const doc = {
      getElementById: (id) => (id === 'rp9-map' ? racine(carte) : null),
      querySelector: (sel) => (boites[sel] ? racine(boites[sel]) : null),
    }
    const lecture = vi.spyOn(document, 'getElementById').mockImplementation((id) => doc.getElementById(id))
    const requete = vi.spyOn(document, 'querySelector').mockImplementation((sel) => doc.querySelector(sel))
    initRoofToolPro8.mockClear()
    const cadrerToit = vi.fn(() => true)
    const builderApi = { current: { cadrerToit, setFond: () => {}, setAffectationChaines: () => {} } }
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: { ...CTX, carte: { available: true, maptilerKey: 'K' } } }))
    calepinageApi.calepinages.modulesDisponibles = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.calepinages.brouillon = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.parametres.get.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    window.__taqinorRoofBooted = false
    const rien = () => {}
    try {
      renderHook(() => useAtelierBoot({
        cibleId: '2046', calepinageId: 2046, estCalepinage: true, builderApi, reducedMotion: false,
        setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
        setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
        setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
      }))
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
      // MAJEUR1b — la page hôte donne à l'atelier LA phrase du verdict (fiche du lead, écran de devis), rien sans verdict.
      const { phraseNonLivrable } = initRoofToolPro8.mock.calls[0][0]
      expect(phraseNonLivrable({ livrabilite: { avec: { livrable: false, verdicts_bloquants_avec: ['chargée qu’à 28,6 %'] } } }))
        .toBe('Option batterie non livrable pour cette taille : chargée qu’à 28,6 %')
      expect([phraseNonLivrable(CHIFFRAGE), phraseNonLivrable(null)]).toEqual([null, null])
      initRoofToolPro8.mock.calls[0][0].onHydrationTerminee()
      expect(cadrerToit).toHaveBeenCalledTimes(1)
      expect(cadrerToit).toHaveBeenCalledWith({
        zoomMax: ZOOM_MAX_CADRAGE_ATELIER, basPx: 84,
        margesPx: { haut: 72, gauche: 92, droite: 400, bas: 84 },
      })
    } finally {
      lecture.mockRestore()
      requete.mockRestore()
      window.__taqinorRoofBooted = false
    }
  })
})

/* T4-X9-013 — le bandeau d'un calepinage SANS lead disait « Ville inconnue du moteur : renseigner la ville ou le point
   GPS du lead. » (refus servi du moteur, `design-context` › `cible.refus`) : sans lead, aucune phrase sur une conception. */
describe('T4-X9-013 — libelleCibleEstimee : sans lead, rien', () => {
  it('refus servi : dit avec un lead, tu sans lead', async () => {
    const { libelleCibleEstimee } = await import('./contexteAtelier')
    const cible = { source: 'factures', panneaux: 0, refus: 'Ville inconnue du moteur : renseigner la ville ou le point GPS du lead.' }
    expect(libelleCibleEstimee(cible)).toBe(cible.refus)
    expect(libelleCibleEstimee(cible, { sansLead: true })).toBeNull()
  })
})

/* T4-X2-006 — calepinage SANS lead, enregistré PUIS simulé (simulation automatique, partie après l'enregistrement) : la
   vue Expert ne montrait que l'estimation de l'atelier (« ≈ 21 735 kWh/an (estimation) ») et le Total « production au
   prochain enregistrement », jamais les 27 197 kWh simulés. La lecture est refaite tant que la simulation tourne, et la
   production simulée fraîche part au constructeur dans le bloc `chiffrage` (case « Production » du Total). */
describe('T4-X2-006 — la production simulée fraîche de la pose (useSimulationFraiche, chiffrageAvecSimulation)', () => {
  it('simulation en cours puis faite : le P50 frais est relu, sans geste', async () => {
    const { useSimulationFraiche, INTERVALLE_SIMULATION_MS } = await import('./simulationFraiche')
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      calepinageApi.calepinages.resultat = vi.fn()
        .mockResolvedValueOnce({ data: { simule: false, simulation_automatique: { en_cours: true } } })
        .mockResolvedValue({ data: { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 27197 } } } })
      const { result } = renderHook(() => useSimulationFraiche(1975, 'enregistre-11h03'))
      await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1))
      expect(result.current).toBeNull()
      await vi.advanceTimersByTimeAsync(INTERVALLE_SIMULATION_MS)
      await waitFor(() => expect(result.current).toBe(27197))
    } finally { vi.useRealTimers() }
  })

  /* Lot 24 / O-7 — une simulation dure ~2 min : l'ancien plafond de 12 relectures (60 s) abandonnait la lecture avant la fin.
     Appelants de production : `ToitureDesign.jsx` (`useSimulationEtDuree`, Total du constructeur) et `ResumeAtelier.jsx`
     (`useSimulationFraiche`, résumé « Avancé »). Même règle que l'étape Panneaux : tant que le serveur dit « en cours »,
     un échec réseau n'arrête rien, arrêt au démontage. */
  describe('Lot 24 / O-7 — relecture sans plafond tant que le serveur dit « en cours »', () => {
    const enCours = { data: { simule: false, simulation_automatique: { en_cours: true, job_id: null } } }
    const fait = { data: { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 27197 } } } }
    const tours = async (n, intervalle) => {
      for (let i = 0; i < n; i += 1) await act(async () => { await vi.advanceTimersByTimeAsync(intervalle) })
    }

    it('plus de 12 relectures (au-delà de 60 s), un échec réseau au milieu : le P50 arrive à la fin', async () => {
      const { useSimulationEtDuree, INTERVALLE_SIMULATION_MS } = await import('./simulationFraiche')
      vi.useFakeTimers({ shouldAdvanceTime: true })
      try {
        calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(enCours)
        const { result } = renderHook(() => useSimulationEtDuree(3001, 'enregistre-a'))
        await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1))
        calepinageApi.calepinages.resultat.mockRejectedValueOnce(new Error('réseau coupé'))
        await tours(24, INTERVALLE_SIMULATION_MS) // 2 minutes
        expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThanOrEqual(24)
        expect(result.current.p50).toBeNull()
        calepinageApi.calepinages.resultat.mockResolvedValue(fait)
        await tours(1, INTERVALLE_SIMULATION_MS)
        await waitFor(() => expect(result.current.p50).toBe(27197))
        const lues = calepinageApi.calepinages.resultat.mock.calls.length
        await tours(3, INTERVALLE_SIMULATION_MS)
        expect(calepinageApi.calepinages.resultat.mock.calls.length).toBe(lues) // fini : plus de relecture
      } finally { vi.useRealTimers() }
    })

    it('au démontage, la relecture s’arrête', async () => {
      const { useSimulationEtDuree, INTERVALLE_SIMULATION_MS } = await import('./simulationFraiche')
      vi.useFakeTimers({ shouldAdvanceTime: true })
      try {
        calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(enCours)
        const { unmount } = renderHook(() => useSimulationEtDuree(3002, 'enregistre-b'))
        await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1))
        const avant = calepinageApi.calepinages.resultat.mock.calls.length
        await tours(2, INTERVALLE_SIMULATION_MS)
        expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(avant) // la relecture tournait bien
        unmount()
        const lues = calepinageApi.calepinages.resultat.mock.calls.length
        await tours(4, INTERVALLE_SIMULATION_MS)
        expect(calepinageApi.calepinages.resultat.mock.calls.length).toBe(lues)
      } finally { vi.useRealTimers() }
    })

    /* Lot 24 / O-7 (reprise P1) — une relecture déjà EN VOL avant un enregistrement ne sert pas la nouvelle pose : la réponse
       (le P50 de l'ANCIENNE pose) n'est ni affichée comme à jour au Total (`ToitureDesign.jsx`, `useSimulationEtDuree`) ni
       publiée aux autres écrans, et une relecture repart pour la nouvelle pose. */
    it('une relecture en vol pendant un enregistrement ne publie pas l’ancienne pose, et une relecture repart', async () => {
      const { useSimulationEtDuree, INTERVALLE_SIMULATION_MS, ecouterResultat } = await import('./simulationFraiche')
      vi.useFakeTimers({ shouldAdvanceTime: true })
      try {
        let repondre
        const lente = new Promise((resolve) => { repondre = resolve })
        const ancienne = { data: { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 11111 } } } }
        const nouvelle = { data: { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 22222 } } } }
        calepinageApi.calepinages.resultat = vi.fn().mockResolvedValueOnce(enCours).mockReturnValueOnce(lente).mockResolvedValue(enCours)
        const publies = []
        const arreter = ecouterResultat(3010, (r) => publies.push(r))
        const { result, rerender } = renderHook(({ src }) => useSimulationEtDuree(3010, src), { initialProps: { src: 'enregistre-1' } })
        await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1))
        await tours(1, INTERVALLE_SIMULATION_MS) // la relecture 2 part et reste en vol
        expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2)
        rerender({ src: 'enregistre-2' }) // l'enregistrement 2 arrive pendant ce temps
        await act(async () => { repondre(ancienne) }) // la relecture lente répond avec la simulation de l'ancienne pose
        await tours(1, 0)
        expect(result.current.p50).toBeNull() // jamais le chiffre de l'ancienne pose comme « à jour »
        expect(publies.some((r) => r?.production?.total?.p50_kwh === 11111)).toBe(false)
        expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThanOrEqual(3) // une relecture est repartie
        calepinageApi.calepinages.resultat.mockResolvedValue(nouvelle)
        await tours(2, INTERVALLE_SIMULATION_MS)
        await waitFor(() => expect(result.current.p50).toBe(22222)) // la boucle de la nouvelle pose a repris
        arreter()
      } finally { vi.useRealTimers() }
    })

    it('relireResultatPartage : deux poses différentes ne partagent pas une lecture en vol', async () => {
      const { relireResultatPartage, declarerSource } = await import('./simulationFraiche')
      calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(fait)
      declarerSource(3011, 'a')
      const a = relireResultatPartage(3011)
      declarerSource(3011, 'b') // un enregistrement : la lecture de « a » en vol est dépassée
      await Promise.all([a, relireResultatPartage(3011)])
      expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2) // « a » (jetée), puis UNE seule lecture pour « b » (la relance de « a » et l'appel direct la partagent)
    })

    /* Lot 24 / O-7 (reprise 2) — une erreur DÉFINITIVE (session expirée, droit retiré, calepinage supprimé) arrête la
       relecture ; une coupure ou une erreur serveur la garde, de plus en plus espacée (5 s, 10, 20, 40, plafond 60 s). */
    describe('relecture : erreurs définitives et espacement', () => {
      const erreurHttp = (status) => Object.assign(new Error(`HTTP ${status}`), { response: { status } })
      const avancer = async (ms) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
      const appels = () => calepinageApi.calepinages.resultat.mock.calls.length

      it.each([400, 403, 404])('une réponse %i arrête la relecture (plus aucune requête, même après 5 minutes)', async (status) => {
        const { useSimulationEtDuree, INTERVALLE_SIMULATION_MS } = await import('./simulationFraiche')
        vi.useFakeTimers()
        try {
          calepinageApi.calepinages.resultat = vi.fn().mockResolvedValueOnce(enCours).mockRejectedValue(erreurHttp(status))
          const { result } = renderHook(() => useSimulationEtDuree(3030 + status, 'enregistre-d'))
          await avancer(0)
          expect(appels()).toBe(1)
          await avancer(INTERVALLE_SIMULATION_MS) // la relecture reçoit l'erreur définitive
          expect(appels()).toBe(2)
          await avancer(5 * 60 * 1000)
          expect(appels()).toBe(2)
          expect(result.current.p50).toBeNull()
        } finally { vi.useRealTimers() }
      })

      /* Lot 25 — une session expirée (401) ne se rejoue pas à l'identique mais ne ferme rien : l'écran reste ouvert, on se
         reconnecte EN PLACE (modale) et la relecture reprend d'elle-même, espacée (5 s, 10, 20, plafond 60 s). */
      it('un 401 (session expirée) n’arrête pas la relecture : elle reprend après la reconnexion', async () => {
        const { useSimulationEtDuree } = await import('./simulationFraiche')
        vi.useFakeTimers()
        try {
          calepinageApi.calepinages.resultat = vi.fn().mockResolvedValueOnce(enCours)
            .mockRejectedValueOnce(erreurHttp(401)).mockRejectedValueOnce(erreurHttp(401)).mockResolvedValue(fait)
          const { result } = renderHook(() => useSimulationEtDuree(3042, 'enregistre-g'))
          await avancer(0)
          await avancer(5000) // 401
          await avancer(10000) // 401 encore (la modale de reconnexion est ouverte)
          expect(appels()).toBe(3)
          expect(result.current.p50).toBeNull()
          await avancer(20000) // reconnecté : la relecture est repartie d'elle-même
          expect(appels()).toBe(4)
          expect(result.current.p50).toBe(27197)
        } finally { vi.useRealTimers() }
      })

      /* Lot 25 — quand la relecture s'est arrêtée, l'écran le dit en clair (`PHRASE_SIMULATION_NON_SUIVIE`) au lieu de rester
         sur « Simulation en cours » ; jamais pour une coupure qui réessaie. */
      it('la relecture arrêtée sur une erreur définitive le dit ; une coupure qui réessaie ne le dit pas', async () => {
        const { useRelectureTantQueSimulation } = await import('./simulationFraiche')
        vi.useFakeTimers()
        try {
          let erreur = erreurHttp(404)
          const relire = vi.fn(() => Promise.reject(erreur))
          const { result, rerender } = renderHook(({ src }) => useRelectureTantQueSimulation(true, relire, src), { initialProps: { src: 'a' } })
          expect(result.current).toBe(false)
          await avancer(5000)
          expect(result.current).toBe(true)
          erreur = erreurHttp(503)
          rerender({ src: 'b' }) // une autre pose : la relecture repart, rien n'est dit
          expect(result.current).toBe(false)
          await avancer(5000)
          expect(result.current).toBe(false)
        } finally { vi.useRealTimers() }
      })

      it('une coupure réseau ou un 5xx : on réessaie, 5 s puis 10, 20, 40, plafond 60 s', async () => {
        const { useSimulationEtDuree } = await import('./simulationFraiche')
        vi.useFakeTimers()
        try {
          calepinageApi.calepinages.resultat = vi.fn().mockResolvedValueOnce(enCours)
            .mockRejectedValueOnce(new Error('réseau coupé')).mockRejectedValue(erreurHttp(503))
          renderHook(() => useSimulationEtDuree(3040, 'enregistre-e'))
          await avancer(0)
          expect(appels()).toBe(1)
          // [instant écoulé depuis le départ (s), nombre d'appels attendu] : relectures à 5, 15, 35, 75, 135, 195 s
          let ecoule = 0
          for (const [t, n] of [[4, 1], [5, 2], [14, 2], [15, 3], [34, 3], [35, 4], [74, 4], [75, 5], [134, 5], [135, 6], [194, 6], [195, 7]]) {
            await avancer((t - ecoule) * 1000)
            ecoule = t
            expect(appels(), `à ${t} s`).toBe(n)
          }
        } finally { vi.useRealTimers() }
      })

      it('un succès rend à la relecture sa cadence de 5 s', async () => {
        const { useSimulationEtDuree } = await import('./simulationFraiche')
        vi.useFakeTimers()
        try {
          calepinageApi.calepinages.resultat = vi.fn().mockResolvedValueOnce(enCours)
            .mockRejectedValueOnce(erreurHttp(500)).mockResolvedValue(enCours)
          renderHook(() => useSimulationEtDuree(3041, 'enregistre-f'))
          await avancer(0)
          await avancer(5000) // échec
          await avancer(10000) // reprise après 10 s : succès à 15 s
          expect(appels()).toBe(3)
          await avancer(4000)
          expect(appels()).toBe(3)
          await avancer(1000) // 5 s après le succès
          expect(appels()).toBe(4)
        } finally { vi.useRealTimers() }
      })
    })

    /* UNE relecture partagée : le Total du constructeur (`useSimulationEtDuree`, ToitureDesign.jsx) et le résumé « Avancé »
       (`useSimulationFraiche`, ResumeAtelier.jsx) reprennent le résultat relu par n'importe quel écran (étape Panneaux,
       onglet Production) — plus de bande à 27 197 kWh pendant que le Total garde l'estimation. */
    it('le résultat relu par un autre écran est publié : le Total et le résumé « Avancé » prennent le même chiffre', async () => {
      const { useSimulationEtDuree, useSimulationFraiche, relireResultatPartage } = await import('./simulationFraiche')
      calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(enCours)
      const total = renderHook(() => useSimulationEtDuree(3003, 'enregistre-c'))
      const avance = renderHook(() => useSimulationFraiche(3003, 'enregistre-c'))
      await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
      expect(total.result.current.p50).toBeNull()
      expect(avance.result.current).toBeNull()
      calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(fait)
      await act(async () => { await relireResultatPartage(3003) }) // la relecture d'un AUTRE écran
      expect(total.result.current.p50).toBe(27197)
      expect(avance.result.current).toBe(27197)
    })

    it('deux écrans qui relisent en même temps : une seule requête, le même résultat publié aux deux', async () => {
      const { relireResultatPartage, ecouterResultat } = await import('./simulationFraiche')
      calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(fait)
      const recus = []
      const arreter = ecouterResultat(3004, (r) => recus.push(r))
      const [a, b] = await Promise.all([relireResultatPartage(3004), relireResultatPartage(3004)])
      expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
      expect(a).toBe(b)
      expect(recus).toEqual([fait.data])
      await relireResultatPartage(3004) // la lecture précédente est finie : une nouvelle requête part
      expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(2)
      arreter()
    })

    it('un échec réseau de la relecture partagée est rendu à l’appelant, puis la lecture suivante repart', async () => {
      const { relireResultatPartage } = await import('./simulationFraiche')
      calepinageApi.calepinages.resultat = vi.fn().mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(fait)
      await expect(relireResultatPartage(3005)).rejects.toThrow('réseau')
      await expect(relireResultatPartage(3005)).resolves.toEqual(fait)
    })
  })

  it('simulation périmée : aucun P50 (jamais un chiffre d’un autre document)', async () => {
    const { p50Frais } = await import('./simulationFraiche')
    expect(p50Frais({ simule: true, simulation_perimee: true, production: { total: { p50_kwh: 27197 } } })).toBeNull()
    expect(p50Frais({ simule: true, simulation_perimee: false, production: { total: { p50_kwh: 27197 } } })).toBe(27197)
  })

  /* T4-X8-013 — Résultats montrait « Production simulée de la pose 6 009 kWh » pendant que la feuille « Avancé » disait
     « ≈ 5 390 kWh/an (estimation) » : la lecture du résumé, faite avant la simulation, n'était jamais refaite. Le résultat
     que l'étape Résultats relit est PUBLIÉ : le résumé (et le Total du constructeur) le reprennent, sans seconde lecture. */
  it('T4-X8-013 — le résultat relu par l’étape Résultats met à jour le P50 du résumé ; un autre calepinage, non', async () => {
    const { useSimulationFraiche, publierResultat } = await import('./simulationFraiche')
    calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue({ data: { simule: false } })
    const { result } = renderHook(() => useSimulationFraiche(1978, 'enregistre-15h53'))
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current).toBeNull())
    const frais = { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 6009 } } }
    act(() => publierResultat(9999, frais))
    expect(result.current).toBeNull()
    act(() => publierResultat('1978', frais))
    expect(result.current).toBe(6009)
    act(() => publierResultat(1978, { ...frais, simulation_perimee: true }))
    expect(result.current).toBeNull()
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })

  /* Lot 23 / O-2 (rejeu R85) — ligne Paysage cliquée : la carte disait « 3,58 kWc · 5 × 715 W » et, sous Production,
     « … kWh/an · simulation », le P50 des 6 panneaux enregistrés. Tant que la scène diffère du document enregistré, le
     P50 servi n'est pas celui de la pose à l'écran : aucun P50 « simulation » ne part au constructeur ni au résumé. */
  it('O-2 — scène modifiée non enregistrée : aucun P50 simulé ; enregistrée, le P50 frais revient', async () => {
    const { useSimulationEtDuree, publierPoseModifiee } = await import('./simulationFraiche')
    const servi = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple'))
    const { result } = renderHook(() => useSimulationEtDuree(2023, 'enregistre-14h29'))
    await waitFor(() => expect(result.current.p50).toBe(servi.production.total.p50_kwh))
    act(() => publierPoseModifiee(2023, true))
    expect(result.current.p50).toBeNull()
    expect(result.current.duree).toBeNull()
    // F2 — la cause part au constructeur : la carte du pan dit « enregistrez pour recalculer », pas « — ».
    const { chiffrageAvecSimulation } = await import('./simulationFraiche')
    const bloc = chiffrageAvecSimulation({}, result.current.p50, null, null, null, { repondu: result.current.resultat != null, aEnregistrer: result.current.aEnregistrer })
    expect(bloc.simulation).toEqual({ a_jour: false, a_enregistrer: true })
    act(() => publierPoseModifiee(9999, false)) // un autre calepinage ne rend rien
    expect(result.current.p50).toBeNull()
    act(() => publierPoseModifiee('2023', false))
    expect(result.current.p50).toBe(servi.production.total.p50_kwh)
    expect(result.current.aEnregistrer).toBeFalsy()
    // ACAL2034 — le taux d'ombres proches SERVI (celui de Résultats) suit la même fraîcheur : pose modifiée ⇒ aucun.
    const { publierResultat } = await import('./simulationFraiche')
    const postes = [{ poste: 'ombres_proches', statut: 'compte', perte_pct: 4.7 }]
    act(() => publierResultat(2023, { ...servi, cascade: { ...servi.cascade, postes_lisibles: { ...servi.cascade.postes_lisibles, postes } } }))
    expect(result.current.ombres).toBe(4.7)
    act(() => publierPoseModifiee(2023, true))
    expect(result.current.ombres).toBeNull()
    act(() => publierPoseModifiee(2023, false))
  })

  it('le bloc `chiffrage` du constructeur porte la simulation fraîche ; sans elle, il reste tel quel', async () => {
    const { chiffrageAvecSimulation } = await import('./simulationFraiche')
    const sansLead = { production_annuelle_kwh: { valeur: null, etat: 'non_servi' } }
    expect(chiffrageAvecSimulation(sansLead, 27197)).toEqual({ ...sansLead, simulation: { p50_kwh: 27197, a_jour: true } })
    expect(chiffrageAvecSimulation(null, 27197)).toEqual({ simulation: { p50_kwh: 27197, a_jour: true } })
    expect(chiffrageAvecSimulation(sansLead, null)).toBe(sansLead)
    // ACAL1612 — la durée servie accompagne la simulation fraîche, telle quelle ; sans simulation fraîche, rien.
    const { dureeFraiche } = await import('./simulationFraiche')
    const frais = { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 27197 }, projection: [{ annee: 1, p50_kwh: 27197, x: 1 }, { annee: 25, p50_kwh: 22000 }], duree_de_vie: { motif_omission: '' } } }
    expect(dureeFraiche(frais)).toEqual({ projection: [{ annee: 1, p50_kwh: 27197 }, { annee: 25, p50_kwh: 22000 }], motif_omission: '' })
    expect(dureeFraiche({ ...frais, simulation_perimee: true })).toBeNull()
    // ACAL1634 — l'horizon servi est relayé (entier positif) ; absent ou nul, la clé l'est aussi.
    const avecHorizon = { ...frais, production: { ...frais.production, duree_de_vie: { motif_omission: '', horizon_annees: 30 } } }
    expect(dureeFraiche(avecHorizon).horizon_annees).toBe(30)
    const horizonNul = { ...frais, production: { ...frais.production, duree_de_vie: { motif_omission: '', horizon_annees: null } } }
    expect(dureeFraiche(horizonNul)).not.toHaveProperty('horizon_annees')
    expect(chiffrageAvecSimulation(sansLead, 27197, dureeFraiche(frais)).simulation.duree.projection).toHaveLength(2)
    // ACAL2034 — le taux d'ombres proches SERVI accompagne la simulation fraîche ; non compté ou simulation périmée : rien.
    const { ombresFraiches, pansFrais, chiffrageAvecSimulation: avecSim } = await import('./simulationFraiche')
    // Lot 93 (ACAL853) — le P50 servi par pan, rangé sous l'identifiant de la zone ; libellé en double, simulation périmée : rien.
    const deuxPans = { simule: true, simulation_perimee: false, pose: { pans: [{ cle: 'z1', pan: 'Sud', kwc: 5.68 }, { cle: 'z2', pan: 'Est', kwc: 2.84 }] },
      production: { total: { p50_kwh: 12100 }, par_pan: [{ pan: 'Sud', p50_kwh: 8300 }, { pan: 'Est', p50_kwh: 3800 }] } }
    const servis = [{ cle: 'z1', kwc: 5.68, p50_kwh: 8300 }, { cle: 'z2', kwc: 2.84, p50_kwh: 3800 }]
    expect(pansFrais(deuxPans)).toEqual(servis)
    expect(avecSim({}, 12100, null, 8.52, null, { pans: servis }).simulation.pans).toEqual(servis)
    expect(pansFrais({ ...deuxPans, simulation_perimee: true })).toBeNull()
    expect(pansFrais({ ...deuxPans, pose: { pans: deuxPans.pose.pans.map((p) => ({ ...p, pan: 'Sud' })) } })).toBeNull()
    const avec = (p) => ({ ...frais, cascade: { postes_lisibles: { postes: [{ poste: 'chaleur', statut: 'compte', perte_pct: 3 }, p] } } })
    expect(ombresFraiches(avec({ poste: 'ombres_proches', statut: 'compte', perte_pct: 4.7 }))).toBe(4.7)
    // Rejeu 25 : une vraie simulation sert ce poste « partiel » (un de ses étages n'est pas compté), avec le taux que Résultats montre.
    expect(ombresFraiches(avec({ poste: 'ombres_proches', statut: 'partiel', perte_pct: 8.066 }))).toBe(8.066)
    expect(ombresFraiches(avec({ poste: 'ombres_proches', statut: 'non_compte', perte_pct: null }))).toBeNull()
    expect(ombresFraiches({ ...avec({ poste: 'ombres_proches', statut: 'compte', perte_pct: 4.7 }), simulation_perimee: true })).toBeNull()
    expect(chiffrageAvecSimulation(sansLead, 27197, null, 2.5, 4.7).simulation).toEqual({ p50_kwh: 27197, a_jour: true, kwc: 2.5, ombres_proches_pct: 4.7 })
    expect(chiffrageAvecSimulation(sansLead, 27197, null, 2.5, null).simulation).not.toHaveProperty('ombres_proches_pct')
  })

  /* Lot 69 (D-ACAL-310) — la part « De la consommation » et la consommation de l'étape Résultats sont RELAYÉES à l'outil avec
     la simulation fraîche, lues sur l'exemple de contrat de `GET resultat/` ; une simulation périmée n'en relaie aucune. */
  it('lot 69 — la part (taux_couverture) et la consommation (consommation.total_kwh) servies accompagnent la simulation fraîche', async () => {
    const { chiffrageAvecSimulation, partFraiche, consommationFraiche, p50Frais, kwcFrais } = await import('./simulationFraiche')
    const frais = exempleContrat('calepinage', 'calepinage_resultat')
    const perime = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime')
    expect(partFraiche(frais)).toBe(frais.autoconsommation.taux_couverture)
    expect(consommationFraiche(frais)).toBe(frais.consommation.total_kwh)
    expect(partFraiche(perime)).toBeNull()
    expect(consommationFraiche(perime)).toBeNull()
    const bloc = chiffrageAvecSimulation(null, p50Frais(frais), null, kwcFrais(frais), null, { couverture: partFraiche(frais), consommation: consommationFraiche(frais) })
    expect(bloc.simulation).toEqual({ p50_kwh: frais.production.total.p50_kwh, a_jour: true, kwc: frais.pose.kwc,
      taux_couverture: frais.autoconsommation.taux_couverture, consommation_kwh: frais.consommation.total_kwh })
    // Une consommation nulle ou absente n'est pas relayée (jamais un 0 diviseur).
    expect(consommationFraiche({ ...frais, consommation: { total_kwh: 0 } })).toBeNull()
  })

  /* Lot 69 (ACAL853, fondateur : un seul chiffre par valeur, celui du rapport) — sur l'exemple de contrat de `GET resultat/` : la
     production de l'outil est le P50 seulement si la simulation est complète ET de la taille de la conception à l'écran ; l'économie
     servie (calculée sur l'autre production) n'est alors plus dite, et le P50 n'est jamais comparé à lui-même. */
  it('ACAL853 — tailles égales et simulation complète : le P50 « simulation », sans écart ni économie de la conception ; sinon « estimation »', async () => {
    const { chiffrageAvecSimulation, p50Frais, kwcFrais } = await import('./simulationFraiche')
    const { etatSimulation } = await import('../production/chiffresServis')
    const { texteTotalProduction, texteEconomie, raisonSansValeur, productionServie, ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS } = await import('@roofpro/affichageErp')
    const frais = exempleContrat('calepinage', 'calepinage_resultat')
    const p50 = p50Frais(frais), kwc = kwcFrais(frais), fr = (n) => n.toLocaleString('fr-FR')
    expect(etatSimulation(frais).complet).toBe(true)
    const conception = (k) => ({ kwc: { valeur: k, etat: 'servi' }, production_annuelle_kwh: { valeur: p50 + 3183, etat: 'servi' },
      economie_annee1_mad: { valeur: 9000, etat: 'servi' } })
    const bloc = (c, complet = true) => chiffrageAvecSimulation(c, p50, null, kwc, null, { productionDuRapport: complet })
    // Tailles égales, simulation complète : le P50 partout, dit « simulation » ; ni « écart + 0 % », ni l'économie de l'autre production.
    const egal = bloc(conception(kwc))
    expect(productionServie(egal, kwc)).toBe(p50)
    expect(texteTotalProduction(1, kwc, true, egal)).toBe(`${fr(p50)} kWh/an · simulation`)
    expect(texteEconomie(egal, kwc, '1 MAD/an')).toBe(ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS)
    expect(raisonSansValeur(egal, kwc, 'économie')).toBe('économie : à la mise à jour du devis')
    // Tailles différentes (conception d'une autre puissance que la pose simulée) : la conception reste, dite « estimation », avec SON économie.
    const autre = bloc(conception(kwc + 1))
    expect(texteTotalProduction(1, kwc + 1, true, autre)).toBe(`${fr(p50 + 3183)} kWh/an · estimation`)
    expect(texteEconomie(autre, kwc + 1, '1 MAD/an')).not.toBe(ECONOMIE_A_LA_MISE_A_JOUR_DU_DEVIS)
    expect(autre.economie_annee1_mad).toEqual({ valeur: 9000, etat: 'servi' })
    // Simulation incomplète (borne haute) : la conception reste aussi, dite « estimation » (le P50 n'est que comparé, à côté).
    const incomplet = bloc(conception(kwc), false)
    expect(texteTotalProduction(1, kwc, true, incomplet)).toMatch(new RegExp(`^${fr(p50 + 3183)} kWh/an · estimation · simulation : `))
    expect(incomplet.economie_annee1_mad.etat).toBe('servi')
  })

  /* Lot 25 — le P50 n'est lisible qu'à la puissance simulée : le hook relaie `production.total.kwc` (la « Puissance installée »
     des Résultats) et `chiffrageAvecSimulation` le pose dans `simulation.kwc`, que `affichageErp.ts::p50ADate` compare. */
  it('Lot 25 — la puissance simulée (production.total.kwc) est relayée avec le P50 : hook et bloc chiffrage', async () => {
    const { useSimulationEtDuree, chiffrageAvecSimulation, kwcFrais } = await import('./simulationFraiche')
    const frais = { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 17971, kwc: 11.36 } } }
    calepinageApi.calepinages.resultat = vi.fn().mockResolvedValue({ data: frais })
    const { result } = renderHook(() => useSimulationEtDuree(3051, 'enregistre-k'))
    await waitFor(() => expect(result.current.p50).toBe(17971))
    expect(result.current.kwc).toBe(11.36)
    expect(chiffrageAvecSimulation(null, result.current.p50, null, result.current.kwc)).toEqual({ simulation: { p50_kwh: 17971, a_jour: true, kwc: 11.36 } })
    expect(chiffrageAvecSimulation(null, 17971)).toEqual({ simulation: { p50_kwh: 17971, a_jour: true } }) // puissance inconnue : rien d'inventé
    expect(kwcFrais({ ...frais, simulation_perimee: true })).toBeNull() // jamais la puissance d'une simulation périmée
    expect(kwcFrais({ simule: true, simulation_perimee: false, production: { total: { p50_kwh: 17971 } } })).toBeNull()
  })

  /* Critique lot 25 (k) A1 — `total.kwc` ne compte que les RACCORDÉS (ACAL1602) ; le Total et la bande comparent le kWc de
     TOUS les posés (`zones.ts::kwcTotal`). La puissance relayée est donc celle de la pose (`pose.kwc`), comme `sources.js`. */
  it('critique k A1 — 2 panneaux non raccordés sur 16 : le P50 reste ; une puissance vraiment différente le retire', async () => {
    const { chiffrageAvecSimulation, kwcFrais, p50Frais } = await import('./simulationFraiche')
    const { texteTotalProduction, p50ADate } = await import('@roofpro/affichageErp')
    const fr = (n) => n.toLocaleString('fr-FR')
    const servi = (r) => chiffrageAvecSimulation(null, p50Frais(r), null, kwcFrais(r))
    // 16 × 710 W posés = 11,36 kWc ; 14 raccordés = 9,94 kWc (ce que compte `total.kwc`).
    const partiel = { simule: true, simulation_perimee: false, pose: { total_modules: 16, kwc: 11.36 }, production: { total: { p50_kwh: 15700, kwc: 9.94 } } }
    expect(kwcFrais(partiel)).toBe(11.36)
    expect(p50ADate(servi(partiel), 11.36)).toBe(15700)
    expect(texteTotalProduction(30000, 11.36, true, servi(partiel))).toBe(`${fr(15700)} kWh/an · simulation`)
    // Tous raccordés : les deux puissances coïncident, le P50 reste.
    const complet = { simule: true, simulation_perimee: false, pose: { total_modules: 16, kwc: 11.36 }, production: { total: { p50_kwh: 17971, kwc: 11.36 } } }
    expect(p50ADate(servi(complet), 11.36)).toBe(17971)
    // Puissance vraiment différente (le Total à 19,17 kWc) : le P50 d'une pose de 11,36 kWc n'est jamais montré.
    expect(p50ADate(servi(partiel), 19.17)).toBeNull()
    expect(texteTotalProduction(30000, 19.17, true, servi(partiel))).not.toContain(fr(15700))
    // Bloc `pose` absent (ancien résultat) : repli sur `total.kwc`.
    expect(kwcFrais({ ...partiel, pose: undefined })).toBe(9.94)
  })

  /* ACAL1612 — le chemin RÉEL : `chiffrageAvecSimulation` (le seul producteur du bloc `simulation` lu par l'atelier) puis
     `texteTotalProduction`. L'écart « estimation de l'atelier / P50 servi » est calculé à UN seul endroit (`affichageErp.ts`)
     depuis deux valeurs servies ; aucune clé `ecart_pct` n'est injectée à la main (le défaut passait inaperçu ainsi). */
  it('ACAL1612 — la simulation fraîche servie par chiffrageAvecSimulation donne le Total « simulation : P50 (écart − 15 %) »', async () => {
    const { chiffrageAvecSimulation } = await import('./simulationFraiche')
    const { texteTotalProduction } = await import('@roofpro/affichageErp')
    const servi = { kwc: { valeur: 3.6, etat: 'servi' }, production_annuelle_kwh: { valeur: 4362, etat: 'servi' } }
    const chiffrage = chiffrageAvecSimulation(servi, 5131)
    const fr = (n) => n.toLocaleString('fr-FR')
    expect(texteTotalProduction(4362, 3.6, true, chiffrage)).toBe(`${fr(4362)} kWh/an · estimation · simulation : ${fr(5131)} kWh/an (écart − 15 %)`)
    // P50 inférieur à l'estimation : le signe suit (estimation − P50) / P50.
    expect(texteTotalProduction(4362, 3.6, true, chiffrageAvecSimulation(servi, 4000))).toContain('(écart + 9 %)')
  })
})

/* ACAL1957 — après « Générer le devis » (201), l'atelier RELIT design-context : le bandeau et la cible lisent les
   panneaux du devis créé, jamais le contexte d'avant la création (« Aucune ligne de panneau dans ce devis »). */
describe('ACAL1957 — après generer-devis, le contexte relu porte la cible du devis', () => {
  it('201 annoncé ⇒ design-context relu, la cible servie (source devis) remplace l’ancienne ; un autre calepinage n’y touche pas', async () => {
    const { annoncerDevisGenere } = await import('./contexteAtelier')
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: CTX }))
    const setContexte = vi.fn()
    // Sans `cibleId`, le boot ne part pas : seule l'écoute du devis généré est en jeu.
    const { unmount } = renderHook(() => useAtelierBoot({ calepinageId: 2046, estCalepinage: true, setContexte }))
    act(() => annoncerDevisGenere(9999))
    expect(calepinageApi.calepinages.designContext).not.toHaveBeenCalled()
    act(() => annoncerDevisGenere('2046'))
    await waitFor(() => expect(setContexte).toHaveBeenCalledWith(CTX))
    expect(calepinageApi.calepinages.designContext).toHaveBeenCalledWith(2046)
    expect(setContexte.mock.calls[0][0].cible).toMatchObject({ source: 'devis', panneaux: CTX.cible.panneaux })
    unmount()
    act(() => annoncerDevisGenere(2046))
    expect(calepinageApi.calepinages.designContext).toHaveBeenCalledTimes(1)
  })

  it('chemin de l’écran : le clic RÉEL sur « Générer le devis » (BoutonDevis) fait relire le contexte au vrai useAtelierBoot', async () => {
    const { createElement: h } = await import('react')
    const { render, screen, cleanup } = await import('@testing-library/react')
    const { MemoryRouter } = await import('react-router-dom')
    const userEvent = (await import('@testing-library/user-event')).default
    const { default: BoutonDevis } = await import('../BoutonDevis')
    const DETAIL = detailAvecUnPan().data // un pan posé : sans aucun panneau, le bouton est inactif
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: CTX }))
    calepinageApi.calepinages.genererDevis = vi.fn(() => Promise.resolve({ data: { devis: 46, reference: 'DEV-2611-0046' } }))
    const setContexte = vi.fn()
    function Atelier() {
      useAtelierBoot({ calepinageId: DETAIL.id, estCalepinage: true, setContexte })
      return h(MemoryRouter, null, h(BoutonDevis, { calepinageId: DETAIL.id, detail: DETAIL }))
    }
    render(h(Atelier))
    expect(calepinageApi.calepinages.designContext).not.toHaveBeenCalled() // aucune relecture avant la création
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(setContexte).toHaveBeenCalledWith(CTX))
    expect(calepinageApi.calepinages.designContext).toHaveBeenCalledWith(DETAIL.id)
    expect(setContexte.mock.calls.at(-1)[0].cible).toMatchObject({ source: 'devis', panneaux: CTX.cible.panneaux })
    cleanup()
  })
})

/* Revue ACAL1946 — l'issue de « Générer le devis » vit le temps de l'atelier : le quitter (la page se démonte, y compris
   à la déconnexion) puis rouvrir le MÊME calepinage ne montre plus « Devis … créé » ; une réponse arrivée après la
   fermeture ne repose rien. Vrais `useAtelierBoot` et `BoutonDevis`. */
describe('Revue ACAL1946 — quitter l’atelier oublie l’issue du devis', () => {
  const DETAIL_VIDE = detailAvecUnPan().data // sans devis lié, mais un pan posé
  async function ouvrir() {
    const { createElement: h } = await import('react')
    const { render } = await import('@testing-library/react')
    const { MemoryRouter } = await import('react-router-dom')
    const { default: BoutonDevis } = await import('../BoutonDevis')
    function Atelier() {
      useAtelierBoot({ calepinageId: DETAIL_VIDE.id, estCalepinage: true, setContexte: () => {} })
      return h(MemoryRouter, null, h(BoutonDevis, { calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE }))
    }
    return render(h(Atelier))
  }

  it('créé, quitté, rouvert ⇒ aucune carte ; réponse tardive après fermeture ⇒ jetée', async () => {
    const { screen, cleanup } = await import('@testing-library/react')
    const userEvent = (await import('@testing-library/user-event')).default
    calepinageApi.calepinages.designContext = vi.fn(() => new Promise(() => {}))
    calepinageApi.calepinages.genererDevis = vi.fn(() => Promise.resolve({ data: { devis: 44, reference: 'DEV-2611-0044' } }))
    const premier = await ouvrir()
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect(await screen.findByTestId('cal-devis-cree')).toHaveTextContent('Devis DEV-2611-0044 créé')
    premier.unmount() // on quitte l'atelier
    const rouvert = await ouvrir()
    await screen.findByTestId('cal-generer-devis')
    expect(screen.queryByTestId('cal-devis-cree')).toBeNull()
    rouvert.unmount()

    const attente = {}
    calepinageApi.calepinages.genererDevis = vi.fn(() => new Promise((ok) => { attente.ok = ok }))
    const second = await ouvrir()
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1))
    second.unmount() // fermé pendant la requête
    await act(async () => { attente.ok({ data: { devis: 45, reference: 'DEV-2611-0045' } }) })
    await ouvrir()
    await screen.findByTestId('cal-generer-devis')
    expect(screen.queryByTestId('cal-devis-cree')).toBeNull()
    cleanup()
  })
})

/* J1 (critique lot 25) — le jumeau de l'atelier : un champ au sol TRACÉ (repère est/nord) part au moteur tourné selon
   son azimut (x le long des rangées) ; plein sud, la demande est celle d'avant, au bit près. */
describe('demanderPlanSurfaceDepuis — contour tracé tourné selon l’azimut (J1)', () => {
  const CHAMP = {
    kind: 'sol', id: 'sol-1', contourM: [[-20, -5], [20, -5], [20, 5], [-20, 5]],
    vertices: [[-7.6, 33.5], [-7.5996, 33.5], [-7.5996, 33.5001], [-7.6, 33.5001]],
    moduleLongM: 2.278, moduleCourtM: 1.134, moduleWc: 720, tiltDeg: 25, modulesParTable: 1,
  }
  const etendue = (points, i) => Math.max(...points.map((p) => p[i])) - Math.min(...points.map((p) => p[i]))
  const demandePour = async (surface, partage) => {
    calepinageApi.moteur = { pose: vi.fn(() => Promise.resolve({ data: { total_modules: 1 } })) }
    await demanderPlanSurfaceDepuis({ geometrie: { pin: { lat: 33.57 } } })(surface, partage)
    return calepinageApi.moteur.pose.mock.calls[0][0].demande
  }

  it.each([[90, 10, 40], [270, 10, 40], [135, 50 / Math.SQRT2, 50 / Math.SQRT2]])(
    'azimut %i° : rangées de %f m le long de x, %f m pour les empiler', async (az, rangee, profondeur) => {
      const demande = await demandePour({ ...CHAMP, rowAzimuthDeg: az })
      expect(etendue(demande.contour, 0)).toBeCloseTo(rangee, 9)
      expect(etendue(demande.contour, 1)).toBeCloseTo(profondeur, 9)
      expect(demande.surfaces[0].contour).toEqual(demande.contour)
      expect(demande.surfaces[0].azimut_deg).toBe(az)
    })

  it('dix modules par table : côte à côte au sol, dans la pente pour une ombrière', async () => {
    const sol = await demandePour({ ...CHAMP, modulesParTable: 10 })
    expect(sol.kits[0]).toMatchObject({ modules_par_table: 1, modules_par_rang: 10 })
    const ombriere = await demandePour({ ...CHAMP, kind: 'ombriere', modulesParTable: 2 })
    expect(ombriere.kits[0].modules_par_table).toBe(2)
    expect(ombriere.kits[0]).not.toHaveProperty('modules_par_rang')
  })

  it('P102-01 — la partie commune avec un pan part en zone interdite, tournée comme le contour', async () => {
    const partage = { phrase: 'dite par l’atelier', morceauxM: [[[0, -5], [20, -5], [20, 5], [0, 5]]] }
    const sud = await demandePour({ ...CHAMP, rowAzimuthDeg: 180 }, partage)
    expect(sud.zones).toEqual([{ repere: 'PARTIE-COMMUNE-1', nature: 'INTERDITE', sommets: partage.morceauxM[0], hauteur_m: null, retrait_m: 0 }])
    const est = await demandePour({ ...CHAMP, rowAzimuthDeg: 90 }, partage)
    // la partie commune est la moitié est du champ : ses deux coins est restent ceux du contour tourné
    expect(est.zones[0].sommets.slice(1, 3)).toEqual(est.contour.slice(1, 3))
    expect((await demandePour({ ...CHAMP, rowAzimuthDeg: 90 })).zones).toEqual([])
  })

  it('plein sud (180°) : le contour tracé part tel quel', async () => {
    const demande = await demandePour({ ...CHAMP, rowAzimuthDeg: 180 })
    expect(demande.contour).toEqual(CHAMP.contourM)
    expect(demande.surfaces[0].contour).toEqual(CHAMP.contourM)
  })
})

/* Lot 25 — la réponse rendue à l'atelier porte `_repereTables: 'rangees'` EXACTEMENT quand la demande a été tournée :
   l'enregistreur de l'atelier (`engineDepuisReponseMoteur`) en tire le marqueur `engine.repereTables`. */
describe('demanderPlanSurfaceDepuis — la réponse dit si la demande a été tournée (lot 25)', () => {
  const CHAMP = {
    kind: 'sol', id: 'sol-1', contourM: [[-20, -5], [20, -5], [20, 5], [-20, 5]],
    vertices: [[-7.6, 33.5], [-7.5996, 33.5], [-7.5996, 33.5001], [-7.6, 33.5001]],
    moduleLongM: 2.278, moduleCourtM: 1.134, moduleWc: 720, tiltDeg: 25, modulesParTable: 1,
  }
  const reponsePour = async (surface) => {
    const data = { total_modules: 1, plans: [{ tables: [] }] }
    calepinageApi.moteur = { pose: vi.fn(() => Promise.resolve({ data })) }
    const rendue = await demanderPlanSurfaceDepuis({ geometrie: { pin: { lat: 33.57 } } })(surface)
    return { data, rendue }
  }

  it.each([90, 270, 135])('azimut %i° : la réponse porte _repereTables = "rangees", le reste tel que rendu', async (az) => {
    const { data, rendue } = await reponsePour({ ...CHAMP, rowAzimuthDeg: az })
    expect(rendue).toStrictEqual({ ...data, _repereTables: 'rangees' })
  })

  it.each([[180], [null], ['']])('azimut %s : la réponse est celle du moteur, telle quelle, sans clé', async (az) => {
    const { data, rendue } = await reponsePour({ ...CHAMP, rowAzimuthDeg: az })
    expect(rendue).toBe(data)
    expect('_repereTables' in rendue).toBe(false)
  })

  it('champ au sol NON tracé (sans vertices) à 90° : contour tel quel, réponse sans clé — la règle du mode terrain', async () => {
    const { vertices: _v, ...rectangle } = CHAMP
    const { data, rendue } = await reponsePour({ ...rectangle, rowAzimuthDeg: 90 })
    expect(rendue).toBe(data)
    expect(calepinageApi.moteur.pose.mock.calls[0][0].demande.contour).toEqual(CHAMP.contourM)
  })

  it('ombrière à 90° : contour tel quel, réponse telle quelle', async () => {
    const { data, rendue } = await reponsePour({ ...CHAMP, kind: 'ombriere', rowAzimuthDeg: 90 })
    expect(rendue).toBe(data)
    expect(calepinageApi.moteur.pose.mock.calls[0][0].demande.contour).toEqual(CHAMP.contourM)
  })
})

describe('L66R-G1-02 — la teinte des chaînes au démarrage de l’atelier', () => {
  const servi = exempleContrat('calepinage', 'calepinage_resultat')
  const pousser = async (data) => {
    calepinageApi.calepinages.resultat = vi.fn(() => Promise.resolve({ data }))
    const builder = { setAffectationChaines: vi.fn() }
    await pousserAffectationAtelier(builder, 7)
    return builder.setAffectationChaines
  }

  it('conception à jour : la table servie teinte les modules', async () => {
    expect(await pousser(servi)).toHaveBeenCalledWith(servi.electrique.affectation, 'chaine')
  })

  it('conception en recalcul : aucune teinte tirée de chaînes qui vont changer seules', async () => {
    const enRecalcul = { ...servi, conception: { ...(servi.conception ?? {}), en_recalcul: true } }
    expect(await pousser(enRecalcul)).toHaveBeenCalledWith(null, 'chaine')
  })
})

// ACAL1641 — atelier ouvert pendant un recalcul de la conception : rien à teinter à l'hydratation, la table relue ensuite
// (publiée par la coque) doit arriver à l'outil, sinon le survol d'un module ne dit jamais sa chaîne.
describe('ACAL1641 — la table d’affectation arrivée après l’hydratation est poussée à l’outil', () => {
  it('en recalcul à l’ouverture, puis servie : poussée une fois', async () => {
    const servi = exempleContrat('calepinage', 'calepinage_resultat')
    const enRecalcul = { ...servi, conception: { ...(servi.conception ?? {}), en_recalcul: true } }
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: { ...CTX, carte: { available: true, maptilerKey: 'K' } } }))
    calepinageApi.calepinages.modulesDisponibles = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.calepinages.brouillon = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.calepinages.resultat = vi.fn(() => Promise.resolve({ data: enRecalcul }))
    calepinageApi.parametres.get.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    const setAffectationChaines = vi.fn()
    const builderApi = { current: { cadrerToit: () => true, setFond: () => {}, setAffectationChaines } }
    const rien = () => {}
    initRoofToolPro8.mockClear()
    window.__taqinorRoofBooted = false
    try {
      const { unmount } = renderHook(() => useAtelierBoot({
        cibleId: '2046', calepinageId: 2046, estCalepinage: true, builderApi, reducedMotion: false,
        setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
        setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
        setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
      }))
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
      await act(async () => { initRoofToolPro8.mock.calls[0][0].onHydrationTerminee() })
      await waitFor(() => expect(setAffectationChaines).toHaveBeenLastCalledWith(null, 'chaine'))
      act(() => publierResultat(2046, enRecalcul)) // toujours en recalcul : rien à teinter
      expect(setAffectationChaines).toHaveBeenCalledTimes(1)
      act(() => publierResultat(2046, servi))
      expect(setAffectationChaines).toHaveBeenLastCalledWith(servi.electrique.affectation, 'chaine')
      act(() => publierResultat(2046, servi)) // une fois : les teintes suivantes sont celles de l'étape Électrique
      expect(setAffectationChaines).toHaveBeenCalledTimes(2)
      unmount()
    } finally {
      window.__taqinorRoofBooted = false
    }
  })
})

describe('ACAL2155 — raisonDeRelance : la cause servie de la simulation qui repart', () => {
  it('nomme le motif servi quand la simulation est périmée ; sans motif ou à jour : rien (phrase générale)', async () => {
    const { raisonDeRelance } = await import('./simulationFraiche')
    expect(raisonDeRelance({ simulation_perimee: true, motif: 'le matériel a changé depuis le dernier calcul' }))
      .toBe('La simulation est repartie d’elle-même : le matériel a changé depuis le dernier calcul.')
    expect(raisonDeRelance({ simulation_perimee: true, motif: '' })).toBeNull()
    expect(raisonDeRelance({ simulation_perimee: false, motif: 'le matériel a changé' })).toBeNull()
    expect(raisonDeRelance(null)).toBeNull()
    expect(raisonDeRelance({ simulation_perimee: true, motif: 'Simulation périmée : le matériel a changé.' }))
      .toBe('La simulation est repartie d’elle-même : le matériel a changé.')
  })
})

describe('ACAL2155 — cartesGuide : la péremption de la simulation, lue sur le même signal que Résultats', () => {
  it('simulation en cours ⇒ « en_cours » ; conception du lead en recalcul seule ⇒ dite comme telle ; sinon « a_relancer » ; le plan de pose reste prêt', async () => {
    const { cartesGuide } = await import('../documents/cartesGuide')
    const motif = 'Note de calcul : simulation périmée : le matériel a changé depuis le calcul du 22/12/2026.'

    const servi = [{ code: 'plan_pose_pdf', disponible: true, format: 'pdf' }, { code: 'note_calcul_pdf', disponible: false, motif_indisponible: motif, format: 'pdf' }, { code: 'dxf', disponible: true, format: 'dxf' }]

    const docs = [{ code: 'plan_cablage', disponible: true }, { code: 'rapport_etude', disponible: false, manque: [{ libelle: 'Simulation à jour de la conception enregistrée' }] }]

    const par = (cause, simulationEnCours = false) => Object.fromEntries(cartesGuide(docs, servi, { chainesDansLeDxf: false, enRecalcul: false, causeSansChaine: cause, simulationEnCours }).map((c) => [c.cle, c]))

    const recalcul = par('en_recalcul')

    expect([recalcul.schema.mention, recalcul.dxf.mention]).toEqual(['Provisoire — conception en recalcul', 'Provisoire — conception en recalcul'])

    expect([recalcul.note_calcul.simulation, recalcul.rapport_etude.simulation]).toEqual(['conception_en_recalcul', 'conception_en_recalcul']); expect([par(null, true).note_calcul.simulation, par('en_recalcul', true).rapport_etude.simulation]).toEqual(['en_cours', 'en_cours'])

    expect([recalcul.plan_pose.mention, recalcul.plan_pose.simulation]).toEqual([undefined, undefined]); expect(par('sans_affectation').note_calcul.simulation).toBe('a_relancer')
  })
})

describe('useResolutionDevis — la route devis résout le calepinage lié (ACAL37)', () => {
  const monter = (url = '/ventes/devis/7/design') => renderHook(() => useResolutionDevis(), {
    wrapper: ({ children }) => createElement(MemoryRouter, { initialEntries: [url] },
      createElement(Routes, null,
        createElement(Route, { path: '/ventes/devis/:id/design', element: children }),
        createElement(Route, { path: '/sans-devis', element: children }))),
  })

  it('aucun devis dans l’URL ⇒ le dit, sans appel', () => {
    const { result } = monter('/sans-devis')
    expect(result.current.resolution).toEqual({ calepinageId: null, erreur: 'Aucun devis indiqué.' })
  })

  it('résout le calepinage lié à CE devis', async () => {
    calepinageApi.calepinages.depuisModele = vi.fn(() => Promise.resolve({ data: { id: 31, devis: { id: 7 } } }))
    const { result } = monter()
    await waitFor(() => expect(result.current.resolution).toEqual({ calepinageId: 31, erreur: null }))
    expect(result.current.devisId).toBe('7')
    expect(calepinageApi.calepinages.depuisModele.mock.calls[0][0]).toEqual({ devis_id: 7 })
  })

  it('404 sans détail ⇒ « Devis introuvable. »', async () => {
    calepinageApi.calepinages.depuisModele = vi.fn(() => Promise.reject({ response: { status: 404 } }))
    const { result } = monter()
    await waitFor(() => expect(result.current.resolution.erreur).toBe('Devis introuvable.'))
  })

  it('403 ⇒ le calepinage lu sur la fiche devis, en lecture seule', async () => {
    calepinageApi.calepinages.depuisModele = vi.fn(() => Promise.reject({ response: { status: 403 } }))
    const lire = vi.spyOn(ventesApi, 'getDevisById').mockResolvedValue({ data: { calepinage: { id: 44 } } })
    const { result } = monter()
    await waitFor(() => expect(result.current.resolution).toEqual({ calepinageId: 44, erreur: null, lectureSeule: true }))
    expect(RAISON_LECTURE_SEULE_DROIT).toMatch(/^Lecture seule/)
    lire.mockRestore()
  })
})

describe('Bandeau de position — une fois le toit tracé, la phrase ne dit plus « avant de le tracer »', () => {
  const phrase = async () => (await import('./contexteAtelier')).phraseSiteNonLocalise('Casablanca (ville de référence)')
  const AVANT = 'Position approximative : centre de Casablanca. Placez le repère sur le toit : « Localiser », ou zoomez jusqu’au toit avant de le tracer.'
  const APRES = 'Position approximative : le calcul se fait au centre de Casablanca, pas sur le toit tracé. Placez le repère sur le toit : « Localiser ».'

  it('le tracé rend le bandeau à jour (nouveau rendu de la page), le démontage le remet', async () => {
    calepinageApi.calepinages.designContext = vi.fn(() => new Promise(() => {}))
    const liste = document.createElement('ul')
    liste.id = 'rp9-areas-list'
    liste.innerHTML = '<li data-area-row="a">Zone 1 — à tracer</li>'
    document.body.appendChild(liste)
    window.__taqinorRoofBooted = false
    const rien = () => {}
    const ctx = {
      cibleId: '2046', calepinageId: 2046, estCalepinage: true, builderApi: { current: null }, reducedMotion: false,
      setBrouillonPropose: rien, setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien,
      setCatalogueIndisponible: rien, setContourMessage: rien, setHashBaseBrouillon: rien, setLead: rien,
      setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
    }
    try {
      let rendus = 0
      const { unmount } = renderHook(() => { rendus += 1; return useAtelierBoot(ctx) })
      expect(await phrase()).toBe(AVANT)
      const avant = rendus
      await act(async () => { liste.firstElementChild.textContent = 'Zone 1 — 84 m²' })
      await waitFor(() => expect(rendus).toBeGreaterThan(avant))
      expect(await phrase()).toBe(APRES)
      unmount()
      expect(await phrase()).toBe(AVANT)
    } finally {
      liste.remove()
      window.__taqinorRoofBooted = false
    }
  })
})

/* « Reprendre » et « Réessayer » rechargent l'atelier : la reprise doit porter le jeton VIVANT du document. Une section écrite
   (horizon, terrain, pente…) sur une scène modifiée l'avance sans changer la clé du brouillon. Vrais hooks, stockages jsdom. */
describe('Reprise après une écriture de section', () => {
  const [E1, E2, E3] = ['1', '2', '3'].map((c) => c.repeat(64))
  const ids = { calepinageId: 2046, utilisateurCourantId: 7 }
  const doc = (id) => ({ version: 2, zones: [{ id }] })
  const T4 = '2026-12-24T04:00:00.000Z'
  const cle = (hash) => `calepinage_brouillon:2046:7:${hash}`
  const contenus = () => Object.entries({ ...window.localStorage }).filter(([k]) => /brouillon(_garde)?:/.test(k)).map(([, v]) => JSON.parse(v).layout.zones[0].id).sort()
  const ecrireSectionSurSceneModifiee = (apres) => appliquerSectionEcrite(
    { appliquerALaScene: () => {}, poserEmpreinte: () => {}, sceneModifiee: () => true, rebaserScene: () => {} }, 'horizonProfile', {}, apres)

  const reprises = (brouillonPropose = null, scene = null, hashBaseBrouillon = E1) => renderHook(() => useReprisesBrouillon({
    ...ids, hashBaseBrouillon, brouillonPropose, setBrouillonPropose: () => {}, setGenError: () => {},
    builderApi: { current: { serializeLayout: () => scene } }, confirm: async () => true,
  }))

  /** Ouvre l'atelier sur le document servi (empreinte + dessin) : la scène chargée et le brouillon proposé. */
  const ouvrir = async (empreinte, servi, auServeur = null) => {
    initRoofToolPro8.mockClear()
    calepinageApi.calepinages.designContext = vi.fn(() => Promise.resolve({ data: {
      ...CTX, geometrie: { ...CTX.geometrie, roof_layout: servi, empreinte_document: empreinte }, carte: { available: true, maptilerKey: 'K' } } }))
    calepinageApi.calepinages.modulesDisponibles = vi.fn(() => Promise.resolve({ data: null }))
    calepinageApi.calepinages.brouillon = vi.fn(() => Promise.resolve({ data: auServeur }))
    calepinageApi.parametres.get.mockResolvedValue(reponseContrat('calepinage', 'parametres_calepinage'))
    window.__taqinorRoofBooted = false
    const rien = () => {}
    let propose = null
    const { result, unmount } = renderHook(() => useAtelierBoot({
      cibleId: '2046', ...ids, estCalepinage: true, builderApi: { current: null }, reducedMotion: false,
      setBrouillonPropose: (v) => { propose = typeof v === 'function' ? v(propose) : v },
      setBuilderApiActuel: rien, setBuilderReady: rien, setContexte: rien, setCatalogueIndisponible: rien, setContourMessage: rien,
      setHashBaseBrouillon: rien, setLead: rien, setLoadError: rien, setStatus: rien, setSceneHydratee: rien, setRepereErreur: rien,
    }))
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current.brouillonEnLecture).toBe(false))
    const hydrate = JSON.stringify(initRoofToolPro8.mock.calls[0][0].hydrate)
    unmount(); window.__taqinorRoofBooted = false
    return { hydrate, propose }
  }

  const propre = () => { window.localStorage.clear(); window.sessionStorage.clear(); rechargerSansGardeMock.mockClear() }
  beforeEach(propre)
  afterEach(propre)

  it('« Réessayer » (catalogue) : la scène en cours est reprise sur le document que la section vient de faire avancer', async () => {
    window.localStorage.setItem(cle(E1), JSON.stringify({ layout: doc('en-cours'), horodatage: T4 }))
    const { result } = reprises(null, doc('en-cours'))
    ecrireSectionSurSceneModifiee(E2)
    result.current.reessayerCatalogue()
    expect(rechargerSansGardeMock).toHaveBeenCalledTimes(1)
    const { hydrate, propose } = await ouvrir(E2, doc('servi'))
    expect(hydrate).toContain('en-cours')
    expect(propose).toBeNull()
  })

  it.each([['daté', {}], ['périmé', { perime: true }]])('« Reprendre » un brouillon %s : lui est chargé, le travail en cours reste rangé', async (_nom, marque) => {
    const choisi = { layout: doc('choisi'), horodatage: T4, ...marque }
    window.localStorage.setItem(`calepinage_brouillon_garde:2046:7:${T4}`, JSON.stringify({ ...choisi, base: E1 }))
    window.localStorage.setItem(cle(E1), JSON.stringify({ layout: doc('en-cours'), horodatage: '2026-12-24T05:00:00.000Z' }))
    const { result } = reprises(choisi)
    ecrireSectionSurSceneModifiee(E2)
    await act(async () => { await result.current.reprendreBrouillon() })
    const { hydrate, propose } = await ouvrir(E2, doc('servi'))
    expect(hydrate).toContain('choisi')
    expect(propose).toBeNull()
    expect(contenus()).toEqual(['choisi', 'en-cours'])
  })

  it('un enregistrement change la clé : le jeton d’une section écrite AVANT lui ne sert plus', async () => {
    const vue = renderHook(({ hashBaseBrouillon }) => useReprisesBrouillon({
      ...ids, hashBaseBrouillon, brouillonPropose: null, setBrouillonPropose: () => {}, setGenError: () => {},
      builderApi: { current: { serializeLayout: () => doc('en-cours') } },
    }), { initialProps: { hashBaseBrouillon: E1 } })
    ecrireSectionSurSceneModifiee(E2)
    vue.rerender({ hashBaseBrouillon: E3 })
    vue.result.current.reessayerCatalogue()
    expect(JSON.parse(window.sessionStorage.getItem('calepinage_reprise:2046:7')).base).toBe(E3)
  })

  it('un enregistrement survenu entre-temps : la reprise est écartée, DITE, gardée et proposée devant une copie plus récente', async () => {
    const { result } = reprises(null, doc('en-cours'))
    result.current.reessayerCatalogue()
    const collegue = { layout: doc('autre-appareil'), horodatage: '2099-01-01T00:00:00.000Z', base_empreinte: E1 }
    const { hydrate, propose } = await ouvrir(E3, doc('collegue'), collegue)
    expect(hydrate).toContain('collegue')
    expect(hydrate).not.toContain('en-cours')
    expect(propose).toMatchObject({ layout: doc('en-cours'), perime: true, repriseEcartee: true })
    expect(contenus()).toContain('en-cours')
    // Rechargé sans rien choisir : toujours proposé.
    expect((await ouvrir(E3, doc('collegue'))).propose.layout).toEqual(doc('en-cours'))
  })

  it('le travail écarté a justement été enregistré (document servi identique) : rien à dire, rien à garder', async () => {
    reprises(null, doc('en-cours')).result.current.reessayerCatalogue()
    expect((await ouvrir(E3, doc('en-cours'))).propose).toBeNull()
    expect(contenus()).toEqual([])
  })

  it('stockage local plein : la reprise écartée est remise en attente et proposée, jamais perdue', async () => {
    reprises(null, doc('en-cours')).result.current.reessayerCatalogue()
    const refus = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function poser(k, v) {
      if (this === window.localStorage) throw new Error('QuotaExceededError')
      Object.defineProperty(this, k, { value: String(v), configurable: true, enumerable: true, writable: true })
    })
    try { expect((await ouvrir(E3, doc('collegue'))).propose.layout).toEqual(doc('en-cours')) } finally { refus.mockRestore() }
    expect(JSON.parse(window.sessionStorage.getItem('calepinage_reprise:2046:7')).layout).toEqual(doc('en-cours'))
  })
})
