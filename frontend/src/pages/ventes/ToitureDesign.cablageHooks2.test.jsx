import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, waitFor } from '@testing-library/react'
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

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useCanListAssignableUsers: () => true }))

const setBatimentOsmPropose = vi.fn()

import '../../test/toitureDesignHarnessCalepinage'
import {
  initRoofToolPro8, rendreCalepinage, rendreLead, reinitialiserBootMinimal, stubberEmpreinteOsm,
} from '../../test/toitureDesignHarness'
import api from '../../api/axios'
import crmApi from '../../api/crmApi'
import calepinageApi from '../../api/calepinageApi'
import { reessayerRelecture } from '../../features/calepinage/commun/lecturePretAEnvoyer'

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
    expect(majChiffrage.mock.calls.at(-1)[0]).toEqual(CTX.chiffrage ?? null)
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
