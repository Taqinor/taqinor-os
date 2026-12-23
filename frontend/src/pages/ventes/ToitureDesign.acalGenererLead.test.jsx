import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* ACAL97 (C-ACAL-102) — « Générer le devis » de l'atelier LEAD ne re-poste
   plus le layout BRUT après from-layout : from-layout range DÉJÀ la conception
   enrichie côté serveur (`_pans_geometry`…) ; l'ancienne étape 2 « persistance
   idempotente best-effort » (POST /ventes/devis/<id>/layout/) l'écrasait.
   Seul le client HTTP est simulé, comme dans les autres tests ToitureDesign. */

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

import '../../test/toitureDesignHarnessCalepinage'
import { initRoofToolPro8, rendreLead, rendreCalepinage, reinitialiserBoot, simulerApiLead }
  from '../../test/toitureDesignHarness'
import calepinageApi from '../../api/calepinageApi'
import { reponseContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import api from '../../api/axios'
import { choisirPaletteAcces, couleurAccesActive, solarAccessColorRGB } from '@rooflib/shadingEngine'
import CONTRAT from '../../../../backend/django_core/apps/ventes/contract_samples/devis_from_layout.json'

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserBoot()
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ToitureDesign — mode lead : Générer (ACAL97)', () => {
  it('Générer (mode lead) n’appelle pas /ventes/devis/<id>/layout/', async () => {
    simulerApiLead(api)
    api.post.mockImplementation((url) => {
      if (url === '/ventes/devis/from-layout/') {
        return Promise.resolve({ status: 201, data: { id: 501, reference: 'DEV-ACAL97-1' } })
      }
      return Promise.resolve({ data: {} })
    })

    rendreLead(88)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    await userEvent.click(await screen.findByRole('button',
      { name: /^Générer le devis$/ }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/ventes/devis/from-layout/', expect.objectContaining({ lead: '88' })))
    expect((await screen.findAllByText(/DEV-ACAL97-1/)).length).toBeGreaterThan(0)
    const urls = api.post.mock.calls.map(([url]) => url)
    expect(urls).not.toContain('/ventes/devis/501/layout/')
    expect(urls.filter((u) => /\/ventes\/devis\/\d+\/layout\/$/.test(u))).toEqual([])
  })

  it('un 409 {hors_reseau} de from-layout affiche le motif serveur', async () => {
    // ACAL369 (C-ACAL-VER2-41) — corps IMPORTÉ du contrat (PACT13), tel quel puis
    // sans `detail` (la forme `{hors_reseau}` seule relevée par la sonde) : le motif
    // nommé s'affiche mot pour mot, jamais « Composition invalide… ».
    const exemple = CONTRAT.exemple_409_hors_reseau
    const { detail: _detail, ...sansDetail } = exemple
    for (const corps of [exemple, sansDetail]) {
      reinitialiserBoot()
      simulerApiLead(api)
      api.post.mockImplementation((url) => (url === '/ventes/devis/from-layout/'
        ? Promise.reject({ response: { status: 409, data: corps } })
        : Promise.resolve({ data: {} })))
      rendreLead(88)
      await userEvent.click(await screen.findByRole('button', { name: /^Générer le devis$/ }))
      expect((await screen.findAllByText(exemple.hors_reseau)).length).toBeGreaterThan(0)
      expect(screen.queryByText(/Composition invalide/)).toBeNull()
      cleanup()
    }
  })
})

describe('ToitureDesign — mode lead : palette d’accès solaire (F6)', () => {
  it('le mode lead garde la palette du site (rouge → vert), même après un atelier ERP', async () => {
    choisirPaletteAcces('atelier')
    simulerApiLead(api)
    rendreLead(88)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(couleurAccesActive(0)).toEqual(solarAccessColorRGB(0))
  })
  // ACAL1340 — le démarrage de l'atelier pose la palette bleu nuit → or aussi en Expert et sur l'onglet Horizon,
  // sans passer par l'étape Panneaux.
  it('ACAL1340 — atelier ouvert en Expert sur l’onglet Horizon : palette bleu nuit → or, jamais celle du site', async () => {
    const clef = 'calepinage.mode_expert.anonyme'
    try {
      window.localStorage.setItem(clef, '1')
      choisirPaletteAcces('site')
      calepinageApi.calepinages.designContext.mockResolvedValue(
        reponseContrat('calepinage', 'calepinage_design_context'))
      const id = exempleContrat('calepinage', 'calepinage_design_context').calepinage.id
      rendreCalepinage(id, '?mode=expert&onglet=horizon')
      const coque = await screen.findByTestId('cal-coque')
      await waitFor(() => expect(coque).toHaveAttribute('data-expert', '1'))
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
      expect(await screen.findByRole('tab', { name: /Horizon lointain/ })).toHaveAttribute('aria-selected', 'true')
      expect(couleurAccesActive(0)).toEqual({ r: 0x1f / 255, g: 0x3b / 255, b: 0x73 / 255 })
      expect(couleurAccesActive(0)).not.toEqual(solarAccessColorRGB(0))
    } finally {
      try { window.localStorage.removeItem(clef) } catch { /* ignoré */ }
    }
  })

  // ACAL967 — le statut de chargement passe par `phraseCalepinageCharge` : jamais « Calepinage Calepinage … ».
  it('ACAL967 — titre « Calepinage (copie) » : le statut de l’atelier dit « Calepinage (copie) chargé », sans mot doublé', async () => {
    const ctx = structuredClone(exempleContrat('calepinage', 'calepinage_design_context'))
    ctx.calepinage.titre = 'Calepinage (copie)'
    ctx.modifiable = true
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: ctx })
    rendreCalepinage(ctx.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const statut = await screen.findByText(/^Calepinage \(copie\) chargé\./)
    expect(statut).toHaveTextContent('Calepinage (copie) chargé. Ajustez la conception, puis « Enregistrer le calepinage ».')
    expect(document.body.textContent).not.toMatch(/Calepinage Calepinage/)
  })
  it('ACAL967 — lecture seule, titre « Calepinage (copie) » : même règle, sans mot doublé', async () => {
    const ctx = structuredClone(exempleContrat('calepinage', 'calepinage_design_context'))
    ctx.calepinage.titre = 'Calepinage (copie)'
    ctx.modifiable = false
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: ctx })
    rendreCalepinage(ctx.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const statut = await screen.findByText(/^Calepinage \(copie\) en lecture seule/)
    expect(statut).toHaveTextContent('Calepinage (copie) en lecture seule — consultation de la conception.')
    expect(document.body.textContent).not.toMatch(/Calepinage Calepinage/)
  })
  // ACAL993 — le design-context est lu UNE fois à l'ouverture : ni au fil du temps, ni à chaque geste.
  it('ACAL993 — design-context lu une seule fois : ni au fil de 3,2 s, ni à des gestes (pointerdown) sans enregistrement', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    const id = exempleContrat('calepinage', 'calepinage_design_context').calepinage.id
    rendreCalepinage(id)
    await screen.findByTestId('cal-coque')
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    await waitFor(() => expect(calepinageApi.calepinages.designContext).toHaveBeenCalledTimes(1))
    for (let i = 0; i < 4; i += 1) {
      fireEvent.pointerDown(document.body)
      fireEvent.pointerUp(document.body)
      fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    }
    // Horloge réelle : un intervalle posé au boot (relecture toutes les 1,5 s) échappe à des horloges simulées installées après lui.
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 3200)) })
    expect(calepinageApi.calepinages.designContext).toHaveBeenCalledTimes(1)
  })
})
