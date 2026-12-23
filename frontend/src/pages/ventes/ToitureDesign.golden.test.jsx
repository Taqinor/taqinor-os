import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, waitFor, act } from '@testing-library/react'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* SPL194 — GOLDEN de l'écran ToitureDesign dans ses TROIS modes (lead, devis,
   calepinage), capturé sur le code AVANT tout déplacement (SPL213-SPL216).

   Pour chaque mode on épingle (1) le DOM de document.body une fois le boot
   résolu et (2) le JOURNAL des appels du builder simulé (options passées à
   `initRoofToolPro8`, dont le payload d'hydratation issu de
   leadToBuilderPayload / contexteToDevisPayload / contexteCalepinageVersPayload,
   et les méthodes de l'API builder appelées), pour que l'effet de boot soit
   prouvé et pas seulement le DOM.

   Les charges utiles viennent des exemples de contrat COMMITTÉS (PACT13).
   Régénérer volontairement : `VITE_UPDATE_GOLDEN=1 npx vitest run
   src/pages/ventes/ToitureDesign.golden.test.jsx`. */

const journalApi = []
const enregistrer = (nom, valeur) => vi.fn((...args) => {
  journalApi.push({ appel: nom, args })
  return valeur
})
const serializeLayout = enregistrer('serializeLayout', LAYOUT)
const snapshot = enregistrer('snapshot', null)
const setReferenceContourVisible = enregistrer('setReferenceContourVisible')
const recommencerDepuisTraceClient = enregistrer('recommencerDepuisTraceClient', true)

// Rendu hors Provider : le golden fige l'écran d'un utilisateur qui a le droit d'écrire les
// réglages de la société (ACAL893), comme avant ; le lien « Régler le défaut » reste figé.
vi.mock('../../features/calepinage/commun/useReglagesSociete', async (importOriginal) => ({
  ...(await importOriginal()), usePeutReglerSociete: () => true,
}))

vi.mock('../../hooks/useHasPermission', () => ({ useIsAdmin: () => false, useCanListAssignableUsers: () => true })) // hors Provider (ACAL2107)
import '../../test/toitureDesignHarnessCalepinage'
import '../../test/toitureDesignHarnessNavigation'
import {
  initRoofToolPro8, LAYOUT, LEAD_88, ecranCalepinage, ecranDevis, ecranLead,
  brancherBoot, simulerApiLead,
} from '../../test/toitureDesignHarness'
import api from '../../api/axios'
import calepinageApi from '../../api/calepinageApi'

const DOSSIER = resolve(dirname(fileURLToPath(import.meta.url)),
  '../../features/calepinage/__golden__')
const MAJ = !!import.meta.env.VITE_UPDATE_GOLDEN

function figer(nom, contenu) {
  const chemin = resolve(DOSSIER, nom)
  if (MAJ || !existsSync(chemin)) {
    mkdirSync(DOSSIER, { recursive: true })
    writeFileSync(chemin, contenu)
  }
  const CR = String.fromCharCode(13)
  const attendu = readFileSync(chemin, 'utf8').split(CR).join('')
  expect(contenu).toBe(attendu)
}

// Journal JSON : fonctions -> "[fn]", ordre des clés conservé.
const jsonStable = (v) => JSON.stringify(
  v, (_k, x) => (typeof x === 'function' ? '[fn]' : x), 2) + '\n'

function journalDuBoot() {
  return {
    initRoofToolPro8_appels: initRoofToolPro8.mock.calls.map(([o]) => o),
    api_builder_appels: journalApi,
  }
}

async function bootEtDom(ui, { coque = false } = {}) {
  render(ui)
  await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
  // Coque (22/11) : l'écran d'étape est paresseux ; le golden attend qu'il soit monté (sinon le
  // squelette de chargement ou l'écran selon la charge de la machine : golden instable).
  if (coque) await waitFor(() => expect(document.querySelector('.cal-coque-ecran-hote')).not.toBeNull(), { timeout: 15000 })
  // Lot 22 — l'étape Toit relit le constructeur sur une minuterie de 500 ms (`useEtatToit`) : son bloc « Soleil » (lu
  // sur `#rp9-sun-hour`, défaut 12 du constructeur, monté APRÈS elle) n'apparaît qu'à la première relecture, avant ou
  // après la capture selon la charge de la machine (golden instable : présent en devis, absent en calepinage). Le
  // golden attend cette relecture : la capture ne dépend plus de l'horloge réelle.
  if (coque) await waitFor(() => expect(document.querySelector('[data-testid="cal-toit-soleil"]')).not.toBeNull(), { timeout: 5000 })
  await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
  // Les ids générés par React (useId : `_r_i_`) dépendent du nombre de rendus déjà faits dans le
  // process (minutage, ordre des tests) : CI = `_r_1m_`, local = `_r_i_`. Renumérotés par ordre
  // d'apparition ; la structure comparée reste intacte.
  const vus = new Map()
  return document.body.innerHTML.replace(/></g, '>\n<')
    .replace(/_r_[0-9a-z]+_/g, (m) => {
      if (!vus.has(m)) vus.set(m, `_r_${vus.size}_`)
      return vus.get(m)
    })
}

// Les SONDAGES périodiques relisent `serializeLayout` : garde de sortie et pose vivante (1500 ms),
// résumé de l'atelier (`ResumeAtelier`, 1000 ms), brouillon (4000 ms). Sur une CI chargée, un test plus
// long que la période y ajoutait un appel (file de fusion du lot 14 : 2 040 ms, un tic de
// `ResumeAtelier` en fin de journal ; PR verte : 1 092 ms). Le golden fige le BOOT, pas les sondages :
// aucun intervalle d'une seconde ou plus n'est armé (les plus courts le restent).
const SONDAGE_MIN_MS = 1000
let sondagesEcartes = []
beforeEach(() => {
  vi.clearAllMocks()
  sondagesEcartes = [...new Set([window, globalThis])].map((cible) => {
    const vrai = cible.setInterval.bind(cible)
    return vi.spyOn(cible, 'setInterval')
      .mockImplementation((fn, ms, ...args) => (ms >= SONDAGE_MIN_MS ? 0 : vrai(fn, ms, ...args)))
  })
  journalApi.length = 0
  delete window.__taqinorRoofBooted
  brancherBoot({
    serializeLayout, snapshot, setReferenceContourVisible,
    recommencerDepuisTraceClient,
  })
})
afterEach(() => {
  cleanup()
  sondagesEcartes.forEach((espion) => espion.mockRestore())
  sondagesEcartes = []
  vi.clearAllMocks()
})

describe('ToitureDesign — GOLDEN des trois modes (SPL194)', () => {
  it('mode lead : DOM + journal du builder', async () => {
    simulerApiLead(api, LEAD_88)
    const dom = await bootEtDom(ecranLead(88))
    figer('toitureDesign.lead.html', dom)
    figer('toitureDesign.lead.boot.json', jsonStable(journalDuBoot()))
  })

  it('mode devis : DOM + journal du builder', async () => {
    // ACAL37 (D-ACAL-1) — la route devis ouvre le CALEPINAGE lié (instantané régénéré).
    const CTX = exempleContrat('calepinage', 'calepinage_design_context')
    calepinageApi.calepinages.depuisModele.mockResolvedValue(
      { data: { id: CTX.calepinage.id } })
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    const dom = await bootEtDom(ecranDevis(CTX.calepinage.devis_lie.id), { coque: true })
    figer('toitureDesign.devis.html', dom)
    figer('toitureDesign.devis.boot.json', jsonStable(journalDuBoot()))
  })

  it('mode calepinage : DOM + journal du builder', async () => {
    const CTX = exempleContrat('calepinage', 'calepinage_design_context')
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    const dom = await bootEtDom(ecranCalepinage(CTX.calepinage.id), { coque: true })
    figer('toitureDesign.calepinage.html', dom)
    figer('toitureDesign.calepinage.boot.json', jsonStable(journalDuBoot()))
  })
})
