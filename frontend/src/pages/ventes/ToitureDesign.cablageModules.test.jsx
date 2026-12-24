import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   CALX109 CÂBLAGE — LE CATALOGUE DE MODULES DE LA SOCIÉTÉ ATTEINT L'ATELIER.

   `GET calepinages/<pk>/modules-disponibles/` sert les fiches « module » du stock avec
   leurs VRAIES cotes (contrat `calepinage_modules_disponibles.json`). L'atelier 3D ne parle
   jamais à Django : c'est la PAGE HÔTE qui lit cette porte et transmet la réponse TELLE
   QUELLE au constructeur (`InitOptions.modulesDisponibles`). Sans cette ligne, le sélecteur
   de module de l'atelier n'a rien à proposer et chaque pan reste pavé avec le module par
   défaut, quoi qu'il y ait au stock.

   Même patron, même discipline que `chargerReglagesAtelier` (CALX104/CALX403, éprouvé par
   `ToitureDesign.cablageHooks2.test.jsx`) : porte BEST-EFFORT lancée en parallèle du
   design-context, qui ne bloque JAMAIS le boot et n'invente rien quand elle échoue.

   PACT13 — la charge utile vient de l'exemple COMMITTÉ, jamais d'un objet tapé à la main.
   ========================================================================== */

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

// « Reprendre » recharge la page sans la seconde demande (celle du navigateur) : on observe l'appel, jsdom ne recharge pas.
const rechargerSansGardeMock = vi.hoisted(() => vi.fn())
vi.mock('../../ui/useDirtyGuard', async (original) => ({ ...(await original()), rechargerSansGarde: rechargerSansGardeMock }))

import '../../test/toitureDesignHarnessCalepinage'
import { confirmMock } from '../../test/toitureDesignHarnessNavigation'
import {
  initRoofToolPro8, rendreCalepinage, rendreDevis, rendreLead, reinitialiserBootMinimal, simulerApiLead,
  stubberEmpreinteOsm,
} from '../../test/toitureDesignHarness'
import api from '../../api/axios'
import calepinageApi from '../../api/calepinageApi'
import { memoriserReprise } from '../../features/calepinage/brouillon'
// ACAL311 — la VRAIE application et le VRAI sérialiseur de la consommation de l'atelier.
import { createConsumption, hydratationDeProposition } from '@roofpro/consumption'
import { ctxAtelierNeuf } from '@roofpro/harnaisDocument' // ERR-ACAL311-PANNEAU-ABSENT-ERP
import { appliquerHydratationAuCtx } from '@roofpro/hydratation'
import { serializeConsumption } from '@roofpro/prefill'
import { createProdWindow } from '@roofpro/prodWindow' // ERR-ACAL311 — vrai module, fenêtre absente
import { fallbackPerKwc } from '@rooflib/productionEngine'
import { MESSAGE_ENREGISTREMENT_ECHOUE } from '../../features/calepinage/BoutonDevis'

stubberEmpreinteOsm()

const CTX = exempleContrat('calepinage', 'calepinage_design_context')
const MODULES = exempleContrat('calepinage', 'calepinage_modules_disponibles')

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserBootMinimal()
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CALX109 câblage — le catalogue de modules atteint le constructeur', () => {
  it('le mode CALEPINAGE lit `modules-disponibles` et transmet la réponse TELLE QUELLE', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_modules_disponibles'))

    rendreCalepinage(CTX.calepinage.id)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(calepinageApi.calepinages.modulesDisponibles)
      .toHaveBeenCalledWith(String(CTX.calepinage.id), { suppressErrorToast: true }) // T4-U4-026 — l'écran dit l'échec
    expect(initRoofToolPro8.mock.calls[0][0].modulesDisponibles).toEqual(MODULES)
  })

  it('T4-X3-009 — la PREMIÈRE pose automatique reçoit la cible comptée dans le module de départ (8 × 550 W ⇒ 6 × 710 W)', async () => {
    const contexte = structuredClone(CTX)
    contexte.cible = { ...contexte.cible, panneaux: 8, kwc: 4.4, panel_watt: 550, source: 'factures' }
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: contexte })
    // Le module de départ du constructeur (`moduleDeDepart` : le premier sélectionnable de l'exemple) ; table servie.
    const depart = MODULES.modules.find((e) => e.selectionnable).module.pmaxWc
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      ...MODULES, panneaux_selon_watt: { [String(depart)]: 7 } } })

    rendreCalepinage(CTX.calepinage.id)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].hydrate.devis.cible.panneaux).toBe(7)
  })

  // ACAL30 — RÉÉCRIT : un catalogue illisible n'empêche pas de REGARDER la conception (le
  // boot a lieu, aucun module inventé), mais il INTERDIT l'enregistrement : sans catalogue,
  // le module de chaque pan retombait en silence sur le défaut 720 Wc (porte ATL-10).
  it('catalogue en échec → Enregistrer refusé (le boot a lieu, aucun module inventé, aucun POST)', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockRejectedValue(new Error('403'))

    rendreCalepinage(CTX.calepinage.id)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    // `null` = aucun catalogue transmis : rien n'est inventé côté atelier.
    expect(initRoofToolPro8.mock.calls[0][0].modulesDisponibles).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    const refus = await screen.findByTestId('cal-erreur-enregistrement')
    expect(refus.textContent).toMatch(/Catalogue des modules indisponible : rien n’est enregistré/)
    // T4-B4-002 — jamais un message mort : « Réessayer » relit le catalogue (le tracé est gardé pour la reprise).
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()
  })

  // T4-U4-026 — la lecture ratée se dit DÈS l'ouverture (avec « Réessayer »), pas seulement au clic sur Enregistrer.
  it('T4-U4-026 — catalogue en échec : « Catalogue des modules indisponible » et « Réessayer » dès l’ouverture', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockRejectedValue(new Error('403'))
    rendreCalepinage(CTX.calepinage.id)
    const refus = await screen.findByTestId('cal-erreur-enregistrement')
    expect(refus.textContent).toMatch(/Catalogue des modules indisponible/)
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  // T4-B4-002 — sur une pile chargée, la première lecture du catalogue restait SANS réponse (délai de 20 s, « annulée »
  // au réseau) : le catalogue passait « indisponible » pour toute la session et Enregistrer était refusé. Le boot relance.
  it('une première lecture du catalogue SANS réponse est relancée : le catalogue atteint le constructeur, Enregistrer part', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles
      .mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })
      .mockResolvedValue(reponseContrat('calepinage', 'calepinage_modules_disponibles'))
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, version: null } })

    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(calepinageApi.calepinages.modulesDisponibles).toHaveBeenCalledTimes(2)
    expect(initRoofToolPro8.mock.calls[0][0].modulesDisponibles).toEqual(MODULES)
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalled())
  })

  it('catalogue lu : Enregistrer part normalement (le refus ne vaut que pour l’échec)', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_modules_disponibles'))
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, version: null } })

    rendreCalepinage(CTX.calepinage.id)
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalled())
  })

  // ACAL37 (D-ACAL-1, D-ACAL-10) — RÉÉCRIT : la route devis ouvre le calepinage lié et
  // charge le catalogue de modules comme le mode calepinage (plus de mode devis à part).
  it('la route DEVIS charge le catalogue du calepinage lié', async () => {
    calepinageApi.calepinages.depuisModele.mockResolvedValue(
      { data: { id: CTX.calepinage.id } })
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_modules_disponibles'))

    rendreDevis(9, '/devis/:id/toiture')

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(calepinageApi.calepinages.depuisModele)
      .toHaveBeenCalledWith({ devis_id: 9 }, { idempotencyKey: expect.any(String) })
    expect(calepinageApi.calepinages.modulesDisponibles)
      .toHaveBeenCalledWith(String(CTX.calepinage.id), { suppressErrorToast: true })
    expect(initRoofToolPro8.mock.calls[0][0].modulesDisponibles).toEqual(MODULES)
  })
})

// ACAL80 — l'ERP ne sert pas `/api/roof-yield` (route d'apps/web) : la page dit au
// constructeur de ne JAMAIS l'appeler (repli table), dans les deux modes.
describe('ACAL80 — point de rendement nul dans l’ERP', () => {
  it('mode CALEPINAGE et mode DEVIS : `rendementPvgis: null` transmis au constructeur', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].rendementPvgis).toBeNull()

    cleanup()
    initRoofToolPro8.mockClear()
    delete window.__taqinorRoofBooted
    // ACAL37 — la route devis ouvre le calepinage lié : même constructeur.
    calepinageApi.calepinages.depuisModele.mockResolvedValue(
      { data: { id: CTX.calepinage.id } })
    rendreDevis(9)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].rendementPvgis).toBeNull()
  })
})

// ACAL311
/* ============================================================================
   ACAL311 — LA CONSOMMATION PROPOSÉE PAR LE SERVEUR ATTEINT L'ATELIER.

   `POST calepinages/<pk>/consommation/proposer/` (ACAL310) convertit les factures du lead
   au barème de la SOCIÉTÉ. L'atelier 3D ne parle jamais à Django : la page HÔTE lui donne
   `proposerConsommation(corps)` (patron de `rendementPvgis`), liée au calepinage ouvert —
   la réponse 200 telle quelle, ou le refus décodé par `refusServeur`. La réponse est posée
   dans le ctx par la VRAIE fonction d'application de l'atelier (`appliquerHydratationAuCtx`)
   et le document enregistré porte la consumption servie.

   PACT13 — la charge utile vient de l'exemple COMMITTÉ, jamais d'un objet tapé à la main.
   ========================================================================== */
const NOM = 'calepinage_consommation_proposee'
const SERVIE = exempleContrat('calepinage', NOM)

/** Le ctx minimal d'un atelier : seule la consommation y vit. */
function ctxAtelier() {
  return {
    consCurve: [], consHandEdited: false, consAppliances: [], consDailyTarget: 0,
    consSeasonal: false, consSummerFactor: 1.3, consWinterFactor: 0.9,
  }
}

describe('ACAL311 — consommation proposée par le serveur', () => {
  it("Reprendre du lead poste source:'lead' et le document enregistré porte la consumption servie", async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_modules_disponibles'))
    calepinageApi.calepinages.proposerConsommation.mockResolvedValue(reponseContrat('calepinage', NOM))
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: false, version: null } })
    // Le builder : la VRAIE application de l'atelier, puis le VRAI sérialiseur de la conso.
    const atelier = ctxAtelier()
    reinitialiserBootMinimal({
      serializeLayout: vi.fn(() => ({ version: 2, zones: [], ...serializeConsumption(atelier) })),
    })

    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const { proposerConsommation } = initRoofToolPro8.mock.calls[0][0]
    expect(typeof proposerConsommation).toBe('function')

    // « Reprendre du lead » : le corps du contrat, vers le calepinage OUVERT.
    const rep = await proposerConsommation(exempleContrat('calepinage', NOM, 'corps_lead'))
    expect(calepinageApi.calepinages.proposerConsommation)
      .toHaveBeenCalledWith(String(CTX.calepinage.id), { source: 'lead' })
    expect(rep).toEqual(SERVIE)
    appliquerHydratationAuCtx(atelier, hydratationDeProposition(rep))

    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalled())
    const [, layout] = calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mock.calls[0]
    expect(layout.consumption.source).toEqual(SERVIE.consumption.source)
    expect(layout.consumption.source.bareme).toBe('societe')
    expect(layout.consumption.courbe24).toEqual(SERVIE.consumption.courbe24)
    expect(layout.consumption.saisons).toEqual(SERVIE.consumption.saisons)
  })

  it('un refus 409 arrive à l’atelier DÉCODÉ (champ nommé), jamais l’erreur axios brute', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    const refus = exempleContrat('calepinage', NOM, 'refus_400_facture')
    calepinageApi.calepinages.proposerConsommation.mockRejectedValue({ response: { status: 409, data: refus } })
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const { proposerConsommation } = initRoofToolPro8.mock.calls[0][0]
    await expect(proposerConsommation(exempleContrat('calepinage', NOM, 'corps_factures')))
      .rejects.toEqual({ message: refus['factures.hiver_mad'], champs: refus })
  })

  // ERR-ACAL311-PANNEAU-ABSENT-ERP — preuve en direct P5.5 : 0 `rp9-cons*` dans l'atelier ERP.
  it("l'atelier CALEPINAGE rend le panneau ; « Reprendre du lead » appelle proposerConsommation", async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.proposerConsommation.mockResolvedValue(reponseContrat('calepinage', NOM))
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const panneau = document.getElementById('rp9-cons-panel')
    expect(panneau).not.toBeNull()
    expect(document.getElementById('rp9-cons-window').textContent).toContain('Affiner ma consommation')
    // Le VRAI module de l'atelier, monté sur le DOM servi par l'ERP, avec l'option du boot.
    const dom = new Proxy({ consPanelEl: panneau }, { get: (t, k) => t[k] ?? null })
    const ctx = { ...ctxAtelierNeuf(), opts: { proposerConsommation: initRoofToolPro8.mock.calls[0][0].proposerConsommation } }
    createConsumption(ctx, dom, {
      renderActive: () => undefined, clampNeeded: (n) => n, monthlyBill: () => 0, fmt1: (n) => String(n),
    }).wire()
    const bouton = panneau.querySelector('[data-cons-action="lead"]')
    expect(bouton.textContent).toBe('Reprendre du lead')
    bouton.click()
    await waitFor(() => expect(calepinageApi.calepinages.proposerConsommation)
      .toHaveBeenCalledWith(String(CTX.calepinage.id), { source: 'lead' }))
    await waitFor(() => expect(ctx.consSource?.bareme).toBe('societe'))
  })

  it('mode LEAD (aucun calepinage) : `proposerConsommation: null` — estimation affichée', async () => {
    simulerApiLead(api)
    rendreLead()
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].proposerConsommation).toBeNull()
  })

  // ERR-ACAL311-PANNEAU-ABSENT-ERP (vague 9) — le panneau était dans le DOM mais restait
  // `hidden` : sans `#rp9-prod-window` ni `/api/roof-production`, aucun plan de production.
  it('`productionAtelier` transmis : sans fenêtre de production, « Affiner ma consommation » devient visible', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    // Vague 10 (rejeu P5.5) — comme le VRAI constructeur (`roof-tool-pro11.ts` : `$('rp9-cons-window')`
    // au boot), l'élément est saisi PENDANT `initRoofToolPro8`, AVANT les re-rendus React
    // déclenchés par `onApiReady`/`onHydrationTerminee`. En direct, React 19 réécrivait
    // `innerHTML` à chaque rendu (objet `__html` neuf) : le module montrait un nœud DÉTACHÉ.
    const bootMinimal = initRoofToolPro8.getMockImplementation()
    let saisiAuBoot = null
    initRoofToolPro8.mockImplementation((options) => {
      saisiAuBoot = document.getElementById('rp9-cons-window')
      return bootMinimal(options)
    })
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    await screen.findByRole('button', { name: /Enregistrer le calepinage/ })
    const { productionAtelier } = initRoofToolPro8.mock.calls[0][0]
    expect(typeof productionAtelier).toBe('function')
    // ACAL994 — l'exemple du contrat porte un `chiffrage` SERVI : la production par kWc de l'atelier est celle du
    // serveur (production ÷ kWc), pas le repli de table (couvert par `useAtelierBoot.test.js`).
    const { production_annuelle_kwh: prodServie, kwc } = exempleContrat('calepinage', 'calepinage_design_context').chiffrage
    expect(productionAtelier({ panels: 10 })).toEqual(fallbackPerKwc(prodServie.valeur / kwc.valeur))
    const fenetre = saisiAuBoot
    expect(fenetre, 'saisi au boot').not.toBeNull()
    expect(fenetre.isConnected, 'le nœud saisi au boot survit aux re-rendus React').toBe(true)
    expect(document.getElementById('rp9-cons-window')).toBe(fenetre)
    expect(fenetre.hidden).toBe(true)
    // Les VRAIS modules de l'atelier sur le DOM servi par l'ERP (aucun `#rp9-prod-window`).
    const ctx = {
      ...ctxAtelierNeuf(), opts: { productionAtelier }, closed: true, centroid: [-7.6, 33.5],
      vertices: [[-7.6, 33.5], [-7.59, 33.5], [-7.59, 33.51]], prodMonth: 0, prodPanels: 0,
      liveResult: { target: 6000, winner: { placedCount: 10, tiltDeg: 10, aspect: 0 } },
    }
    const domConso = new Proxy({ consWindowEl: fenetre }, { get: (t, k) => t[k] ?? null })
    const conso = createConsumption(ctx, domConso, {
      renderActive: () => undefined, clampNeeded: (n) => n, monthlyBill: () => 0, fmt1: (n) => String(n),
    })
    createProdWindow(ctx, new Proxy({}, { get: () => null }), {
      graphs: {}, renderConsumption: conso.renderConsumption, renderLayoutPanel: () => undefined,
      snapshotActiveAreaResult: () => undefined, renderAreasPanel: () => undefined,
    }).syncProductionWindow()
    expect(ctx.prodPanels).toBe(10)
    expect(document.getElementById('rp9-cons-window').hidden, 'visible À L’ÉCRAN (nœud connecté)').toBe(false)
    expect(document.getElementById('rp9-cons-toggle')).not.toBeNull()

    cleanup()
    initRoofToolPro8.mockClear()
    delete window.__taqinorRoofBooted
    simulerApiLead(api)
    rendreLead()
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(typeof initRoofToolPro8.mock.calls[0][0].productionAtelier).toBe('function')
  })

  // Rejeu P5.5 (vague 10) — F5 puis « Enregistrer » AVANT l'hydratation (faite au `load` de
  // la carte, APRÈS `onApiReady`) réécrivait le document sans sa consommation relue.
  it('rien ne s’enregistre entre `onApiReady` et `onHydrationTerminee` (le document relu survit)', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    const serializeLayout = vi.fn(() => ({ version: 2, zones: [] })) // scène NON hydratée : sans `consumption`
    let options = null
    initRoofToolPro8.mockImplementation((o) => {
      options = o
      o.onApiReady?.({ serializeLayout, snapshot: vi.fn(() => null) }) // la carte n'a pas encore fini de charger
    })
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const bouton = await screen.findByRole('button', { name: /Enregistrer le calepinage/ })
    expect(bouton).toBeDisabled()
    await userEvent.click(bouton)
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()
    expect(serializeLayout).not.toHaveBeenCalled()

    await act(async () => { options.onHydrationTerminee?.() })
    await waitFor(() => expect(screen.getByRole('button', { name: /Enregistrer le calepinage/ })).toBeEnabled())
  })

  // CI vague 10 (e2e CAL221/CALX386) — sans clé carte, le boot s'arrête sur « Carte
  // indisponible » et `onHydrationTerminee` n'arrive jamais. Comme sur `main` avant la garde :
  // le bouton est cliquable, l'enregistrement préalable refuse (aucun constructeur) et le
  // refus se lit dans `cal-devis-refus` — ni écriture de layout, ni appel au pont devis.
  // (Sans `enregistrerAvant`, le serveur répondait 409 `roof_layout` → `cal-devis-conflit`,
  // que l'e2e n'attend pas : rouge CI run 41024909999.)
  it('carte absente → Resynchroniser cliquable, refus `cal-devis-refus`, rien n’est écrit ni envoyé', async () => {
    const ctx = { ...CTX, carte: { available: false, maptilerKey: '', mapboxToken: null } }
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: ctx })
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    api.get.mockResolvedValue({ data: [] }) // champs personnalisés de la fiche (indépendant de l'ordre)
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { devis: 1 } })
    rendreCalepinage(CTX.calepinage.id)
    const bouton = await screen.findByTestId('cal-resynchroniser-devis')
    await waitFor(() => expect(bouton).toBeEnabled())
    expect(initRoofToolPro8).not.toHaveBeenCalled()
    // Carte absente : la scène n'a jamais été lue (jamais hydratée), le bouton « Enregistrer le calepinage » est donc GARDÉ
    // (D-ACAL-180 ne le masque qu'une scène lue et propre) — mais désactivé, rien n'est à écrire.
    expect(screen.getByRole('button', { name: /Enregistrer le calepinage/ })).toBeDisabled()
    await userEvent.click(bouton)
    const refus = await screen.findByTestId('cal-devis-refus')
    expect(refus.textContent).toContain(MESSAGE_ENREGISTREMENT_ECHOUE)
    expect(screen.queryByTestId('cal-devis-conflit')).toBeNull()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()
  })

  it('carte présente → Resynchroniser inactif jusqu’à `onHydrationTerminee` (la garde tient)', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    api.get.mockResolvedValue({ data: [] }) // champs personnalisés de la fiche (indépendant de l'ordre)
    let options = null
    initRoofToolPro8.mockImplementation((o) => {
      options = o
      o.onApiReady?.({ serializeLayout: vi.fn(() => ({ version: 2, zones: [] })), snapshot: vi.fn(() => null) })
    })
    rendreCalepinage(CTX.calepinage.id)
    const bouton = await screen.findByTestId('cal-resynchroniser-devis')
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(bouton).toBeDisabled()
    await act(async () => { options.onHydrationTerminee?.() })
    await waitFor(() => expect(screen.getByTestId('cal-resynchroniser-devis')).toBeEnabled())
  })

  // Décision du fondateur (05/12/2026) : « masque le bouton Enregistrer tant que rien n'a changé ».
  describe('bouton « Enregistrer le calepinage » : absent tant que rien n’a changé', () => {
    const SCENE = { version: 2, zones: [{ id: 'z1' }] }
    const enregistrer = () => calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel
    const ouvrir = (scene) => {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      calepinageApi.calepinages.get.mockResolvedValue({ data: { versions: { derniere_le: new Date().toISOString() } } })
      calepinageApi.calepinages.envoyerImage.mockResolvedValue({ data: {} })
      enregistrer().mockResolvedValue({ data: { inchange: false, version: 6 } })
      const serializeLayout = vi.fn(() => scene)
      initRoofToolPro8.mockImplementation((o) => {
        o.onApiReady?.({ serializeLayout, snapshot: vi.fn(() => null) })
        o.onHydrationTerminee?.()
      })
      rendreCalepinage(CTX.calepinage.id)
      return serializeLayout
    }
    const etat = (barre) => within(barre).getByTestId('cal-etat-enregistrement')

    it('document enregistré ouvert : aucun bouton, même après un tic de sondage ; un changement le fait venir ; l’enregistrement réussi le retire', async () => {
      const serializeLayout = ouvrir(SCENE)
      const barre = await screen.findByTestId('cal-enregistrer-calepinage')
      await waitFor(() => expect(etat(barre)).toHaveTextContent(/^Enregistré à \d{2}:\d{2}$/))
      expect(within(barre).queryByRole('button')).toBeNull()
      await new Promise((r) => { setTimeout(r, 1800) }) // un tic de sondage (1,5 s) : ouvrir sans toucher ne marque rien
      expect(within(barre).queryByRole('button')).toBeNull()
      fireEvent.pointerDown(document.body) // ACAL1661 — le geste précède la retouche
      serializeLayout.mockReturnValue({ ...SCENE, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
      await waitFor(() => expect(etat(barre)).toHaveTextContent('Modifications non enregistrées'), { timeout: 5000 })
      await userEvent.click(within(barre).getByRole('button', { name: 'Enregistrer le calepinage' }))
      await waitFor(() => expect(etat(barre)).toHaveTextContent(/^Enregistré à \d{2}:\d{2}$/))
      expect(enregistrer()).toHaveBeenCalledTimes(1)
      expect(within(barre).queryByRole('button')).toBeNull()
    })

    it('brouillon local REPRIS : la scène vient du brouillon, pas de la version enregistrée ⇒ le bouton reste, et part après l’enregistrement réussi', async () => {
      expect(memoriserReprise(window.sessionStorage, { calepinageId: CTX.calepinage.id, utilisateurId: null },
        { ...SCENE, result: { panels: 9 } }, { base: CTX.geometrie.empreinte_document })).toBe(true)
      ouvrir(SCENE)
      const barre = await screen.findByTestId('cal-enregistrer-calepinage')
      const bouton = await within(barre).findByRole('button', { name: 'Enregistrer le calepinage' }, { timeout: 10000 })
      await new Promise((r) => { setTimeout(r, 1800) }) // sans geste, la scène reprise reste « à enregistrer »
      expect(etat(barre)).toHaveTextContent('Modifications non enregistrées')
      await waitFor(() => expect(bouton).toBeEnabled())
      await userEvent.click(bouton)
      await waitFor(() => expect(etat(barre)).toHaveTextContent(/^Enregistré à \d{2}:\d{2}$/))
      expect(within(barre).queryByRole('button')).toBeNull()
    })

    it('brouillon REPRIS puis refus « modifiée ailleurs » : « Recharger » pose LA question de l’atelier, une fois, puis recharge sans celle du navigateur', async () => {
      const id = CTX.calepinage.id
      const base = CTX.geometrie.empreinte_document
      // Le parcours réel : le brouillon reste rangé, et sa reprise est mémorisée.
      window.localStorage.setItem(`calepinage_brouillon:${id}:anonyme:${base}`, JSON.stringify({ layout: SCENE, horodatage: '2026-10-05T09:00:00.000Z' }))
      expect(memoriserReprise(window.sessionStorage, { calepinageId: id, utilisateurId: null }, SCENE, { base })).toBe(true)
      try {
        ouvrir(SCENE)
        enregistrer().mockRejectedValue({ response: { status: 409, data: { code: 'document_modifie', detail: 'Modifiée ailleurs.' } } })
        const barre = await screen.findByTestId('cal-enregistrer-calepinage')
        const bouton = await within(barre).findByRole('button', { name: 'Enregistrer le calepinage' }, { timeout: 10000 })
        await waitFor(() => expect(bouton).toBeEnabled())
        await userEvent.click(bouton)
        confirmMock.mockClear()
        rechargerSansGardeMock.mockClear()
        confirmMock.mockResolvedValueOnce(true)
        await userEvent.click(await screen.findByRole('button', { name: /^Recharger/ }))
        await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1))
        const { description } = confirmMock.mock.calls[0][0]
        expect(description).toContain('gardées en brouillon')
        expect(description).toContain('Recharger quand même ?')
        await waitFor(() => expect(rechargerSansGardeMock).toHaveBeenCalledTimes(1))
      } finally {
        cleanup(); window.localStorage.clear(); window.sessionStorage.clear()
      }
    }, 20000)

    it('Constat 2 — « Reprendre » sur une scène modifiée : une seule confirmation (« Rester » ne laisse aucune reprise en attente), puis le rechargement sans celle du navigateur', async () => {
      const id = CTX.calepinage.id
      const base = CTX.geometrie.empreinte_document
      const ancien = { version: 2, zones: [{ id: 'ancien' }] }
      window.localStorage.setItem(`calepinage_brouillon:${id}:anonyme:${base}`, JSON.stringify({ layout: ancien, horodatage: '2026-10-05T09:00:00.000Z' }))
      const reprise = () => JSON.parse(window.sessionStorage.getItem(`calepinage_reprise:${id}:anonyme`))
      try {
        const serializeLayout = ouvrir(SCENE)
        const reprendre = await screen.findByTestId('cal-brouillon-reprendre')
        const barre = await screen.findByTestId('cal-enregistrer-calepinage')
        await waitFor(() => expect(etat(barre)).toHaveTextContent(/^Enregistré à/))
        fireEvent.pointerDown(document.body)
        serializeLayout.mockReturnValue({ ...SCENE, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
        await waitFor(() => expect(etat(barre)).toHaveTextContent('Modifications non enregistrées'), { timeout: 5000 })
        confirmMock.mockClear()
        confirmMock.mockResolvedValueOnce(false).mockResolvedValueOnce(true) // « Rester », puis « Reprendre »
        await userEvent.click(reprendre)
        await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1))
        expect(reprise()).toBeNull()
        expect(rechargerSansGardeMock).not.toHaveBeenCalled()
        await userEvent.click(screen.getByTestId('cal-brouillon-reprendre'))
        await waitFor(() => expect(rechargerSansGardeMock).toHaveBeenCalledTimes(1))
        expect(confirmMock).toHaveBeenCalledTimes(2)
        expect(reprise()).toEqual({ layout: ancien, base, horodatage: '2026-10-05T09:00:00.000Z' })
      } finally {
        cleanup(); window.localStorage.clear(); window.sessionStorage.clear()
      }
    }, 20000)

    it('Constat 2 — une reprise restée en attente, puis un enregistrement : l’ouverture suivante part du document servi, pas de l’ancien dessin', async () => {
      const cle = `calepinage_reprise:${CTX.calepinage.id}:anonyme`
      window.sessionStorage.setItem(cle, JSON.stringify({
        layout: { version: 2, zones: [{ id: 'ancien-dessin' }] }, base: '0'.repeat(64), horodatage: '2026-10-05T09:00:00.000Z',
      }))
      ouvrir(SCENE)
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
      expect(JSON.stringify(initRoofToolPro8.mock.calls[0][0].hydrate)).not.toContain('ancien-dessin')
      expect(window.sessionStorage.getItem(cle)).toBeNull()
      // … et c'est DIT : le travail écarté est gardé, le bandeau le propose.
      const bandeau = await screen.findByTestId('cal-brouillon-bandeau')
      expect(within(bandeau).getByTestId('cal-brouillon-reprise-ecartee')).toHaveTextContent(
        'Ce brouillon n’a pas été repris : la conception a été enregistrée entre-temps. Votre travail est gardé')
      expect(within(bandeau).getByTestId('cal-brouillon-reprendre')).toBeEnabled()
      expect(Object.values({ ...window.localStorage }).join()).toContain('ancien-dessin')
      cleanup(); window.localStorage.clear()
    })
  })
})

/* ACAL1281 — les groupes d'outils de la coque sont CACHÉS (`hidden`), jamais démontés : changer d'étape garde
   les nœuds `rp9-*` du groupe quitté montés et identiques. */
describe('ACAL1281 — les groupes toit et pose restent montés au changement d\'étape', () => {
  it('ACAL1281 — Toit → Panneaux → Toit : mêmes nœuds rp9-obstacle et rp9-layout-fill, seul hidden change', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_modules_disponibles'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    rendreCalepinage(CTX.calepinage.id)
    await screen.findByTestId('cal-coque')

    const obstacle = document.getElementById('rp9-obstacle')
    const remplir = document.getElementById('rp9-layout-fill')
    expect(obstacle).toBeTruthy()
    expect(remplir).toBeTruthy()
    const groupe = (nom) => document.querySelector(`[data-groupe="${nom}"]`)
    expect(groupe('toit').hidden).toBe(false)
    expect(groupe('pose').hidden).toBe(true)

    await userEvent.click(screen.getByTestId('cal-etape-panneaux'))
    expect(document.getElementById('rp9-obstacle')).toBe(obstacle)
    expect(document.getElementById('rp9-layout-fill')).toBe(remplir)
    expect(obstacle.isConnected).toBe(true)
    expect(groupe('toit').hidden).toBe(true)
    expect(groupe('pose').hidden).toBe(false)

    await userEvent.click(screen.getByTestId('cal-etape-toit'))
    expect(document.getElementById('rp9-obstacle')).toBe(obstacle)
    expect(document.getElementById('rp9-layout-fill')).toBe(remplir)
    expect(groupe('toit').hidden).toBe(false)
    expect(groupe('pose').hidden).toBe(true)
  })
})
