import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, act, fireEvent } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* PV20 — MODE DEVIS de l'écran de conception 3D.

   PACT13 : la charge utile n'est PAS tapée à la main. Elle vient de l'exemple
   COMMITTÉ dans l'app (`apps/ventes/contract_samples/devis_design_context.json`),
   le même fichier que `scripts/check_api_shapes.py` compare au dictionnaire
   RÉELLEMENT renvoyé par `selectors.contexte_conception_devis`. Si le serveur
   change de forme, l'exemple change et ce test casse tout seul.

   Le mode LEAD est verrouillé par un test GOLDEN (dernier bloc) : il doit
   rester strictement inchangé — même appels, même hydratation, même bouton. */

// ACAL37 — l'atelier ouvert sur un devis monte les panneaux du MODULE (droits lus
// sur le store) : on fige le droit, comme les autres tests de l'atelier.
vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))
// ACAL1347 — pour COMPTER les relevés, les autres lecteurs périodiques du document (résumé 1 s, pose vivante 1,5 s,
// minuterie du brouillon) se coupent le temps d'un test ; partout ailleurs ils restent les vrais.
const isoler = vi.hoisted(() => ({ lecteurs: false, brouillon: false, ticBrouillon: null }))
vi.mock('../../features/calepinage/atelier/ResumeAtelier', async (original) => {
  const vrai = await original()
  return { ...vrai, default: (props) => (isoler.lecteurs ? null : vrai.default(props)) }
})
vi.mock('../../features/calepinage/atelier/coque/etapes/panneaux/constructeur', async (original) => {
  const vrai = await original()
  return { ...vrai, usePoseVivante: (actif, api) => vrai.usePoseVivante(isoler.lecteurs ? false : actif, api) }
})
// R105-6 — « Recharger » confirmé recharge SANS la seconde demande (celle du navigateur) : on observe l'appel, jsdom ne recharge pas.
const rechargerSansGardeMock = vi.hoisted(() => vi.fn())
vi.mock('../../ui/useDirtyGuard', async (original) => ({ ...(await original()), rechargerSansGarde: rechargerSansGardeMock }))
vi.mock('../../features/calepinage/brouillon', async (original) => {
  const vrai = await original()
  const minuteurCoupe = { definir: (tic) => { isoler.ticBrouillon = tic; return 1 }, annuler: () => {} }
  return { ...vrai, creerGestionnaireBrouillon: (o) => vrai.creerGestionnaireBrouillon(isoler.brouillon ? { ...o, minuteur: minuteurCoupe } : o) }
})

import '../../test/toitureDesignHarnessCalepinage'
import { navigateMock, confirmMock } from '../../test/toitureDesignHarnessNavigation'
import {
  initRoofToolPro8, serializeLayout, snapshot, setReferenceContourVisible,
  recommencerDepuisTraceClient, rendreCalepinage, LAYOUT, LEAD_88, rendreDevis, rendreLead as rendreEcranLead,
  reinitialiserBoot, simulerApiLead, apiBuilder,
} from '../../test/toitureDesignHarness'
import userEvent from '@testing-library/user-event'
import api from '../../api/axios'
import ventesApi from '../../api/ventesApi'
import crmApi from '../../api/crmApi'
import calepinageApi from '../../api/calepinageApi'
import { toastInfo } from '../../lib/toast'
import { emitSessionRestored } from '../../providers/session-bridge'
import ToitureDesign from './ToitureDesign'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import { MESSAGE_DEVIS_ERREUR_SERVEUR } from '../../features/calepinage/BoutonDevis' // ACAL2078
import { publierPoseModifiee } from '../../features/calepinage/atelier/simulationFraiche' // ACAL2112

/* ACAL37 (D-ACAL-1) — `/ventes/devis/:id/design` ouvre le CALEPINAGE lié :
   `POST calepinages/depuis-modele/ {devis_id}` puis le design-context DU
   CALEPINAGE (contrat `calepinage_design_context.json`, son `devis_lie`
   porte l'en-tête). Les charges utiles restent les exemples COMMITTÉS. */
const CTX_CAL = exempleContrat('calepinage', 'calepinage_design_context')
const CTX_RO = exempleContrat('calepinage', 'calepinage_design_context',
  'exemple_accepte')
const DEVIS_ID = CTX_CAL.calepinage.devis_lie.id
function servirConceptionDevis(reponse = reponseContrat('calepinage', 'calepinage_design_context')) {
  calepinageApi.calepinages.depuisModele.mockResolvedValue(
    { data: { id: reponse.data.calepinage.id } })
  calepinageApi.calepinages.designContext.mockResolvedValue(reponse)
}
beforeEach(() => {
  reinitialiserBoot()
})
// Un brouillon non choisi n'est jamais effacé (constats 3 et 4) : celui d'un test serait proposé au suivant.
const oublierBrouillons = () => Object.keys({ ...window.localStorage }).filter((cle) => cle.startsWith('calepinage_brouillon')).forEach((cle) => window.localStorage.removeItem(cle))
afterEach(() => { cleanup(); oublierBrouillons(); vi.clearAllMocks(); isoler.lecteurs = false; isoler.brouillon = false; isoler.ticBrouillon = null })

describe('ToitureDesign — mode devis (PV20)', () => {
  it('résout le calepinage lié puis boote sur SON design-context (ACAL37)', async () => {
    servirConceptionDevis()

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(calepinageApi.calepinages.depuisModele)
      .toHaveBeenCalledWith({ devis_id: DEVIS_ID }, { idempotencyKey: expect.any(String) })
    expect(calepinageApi.calepinages.designContext)
      .toHaveBeenCalledWith(String(CTX_CAL.calepinage.id))
    // Le contexte DEVIS n'est plus lu : le calepinage est la conception.
    expect(ventesApi.getDevisDesignContext).not.toHaveBeenCalled()

    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.maptilerKey).toBe(CTX_CAL.carte.maptilerKey)
    expect(options.hydrate.lead).toBeUndefined()
    expect(options.hydrate.devis.geometrie).toEqual({
      roof_layout: CTX_CAL.geometrie.roof_layout,
      roof_point: CTX_CAL.geometrie.pin,
      roof_outline: CTX_CAL.geometrie.outline,
    })
    // PV75 — aucune étude bancable rangée sur le devis (mock par défaut).
    expect(options.bankable).toBeNull()

    // L'en-tête porte la référence + le client du DEVIS lié (servis).
    expect(await screen.findByRole('heading', { level: 1 }))
      .toHaveTextContent(CTX_CAL.calepinage.devis_lie.reference)
    expect(screen.getByRole('heading', { level: 1 }))
      .toHaveTextContent(CTX_CAL.calepinage.devis_lie.client_nom)
    expect(screen.queryByTestId('pv20-lecture-seule')).toBeNull()
    expect(screen.queryByRole('button',
      { name: /^Générer le devis$/ })).toBeNull()
    expect(document.getElementById('rp9-address').value)
      .toBe(`${CTX_CAL.calepinage.client_adresse}, ${CTX_CAL.calepinage.client_ville}`)
  })

  // ACAL777 — la facture mensuelle du lead (consommation_lead, ACAL776) part à l'atelier comme
  // repli d'AFFICHAGE des cartes ; rien n'est inventé sans facture servie.
  it('ACAL777 — consommation_lead 900 ⇒ initRoofToolPro8 reçoit factureMensuelleMad 900 ; sans facture : null', async () => {
    expect(CTX_CAL.consommation_lead.facture_mensuelle_mad).toBe(900)
    servirConceptionDevis()
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].factureMensuelleMad).toBe(900)
    cleanup(); vi.clearAllMocks(); reinitialiserBoot()
    const sans = { data: { ...CTX_CAL, consommation_lead: { facture_mensuelle_mad: null, source: null, motif: 'aucune' } } }
    servirConceptionDevis(sans)
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].factureMensuelleMad).toBeNull()
  })

  // ACAL778 — la carte Recommandation nomme l'origine de son chiffre ; la note « chiffre du devis » ne vient
  // QUE de `contexte.calepinage.devis_lie` (option `devisLie`), jamais de `cibleVendue` (vrai par défaut).
  it('ACAL778 — l’étiquette des économies nomme l’estimation de l’atelier ; la note est masquée par défaut', async () => {
    servirConceptionDevis()
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const eco = document.getElementById('rp9-reco-savings')
    expect(eco.parentElement).toHaveTextContent('Économies (estimation de l’atelier, plafonnée à la facture)')
    expect(document.getElementById('rp9-reco-savings-note')).toHaveAttribute('hidden')
  })

  it('ACAL1268 — lead de pompage : l’atelier ne montre ni économies ni production du réseau, renvoie au devis agricole', async () => {
    const reponse = reponseContrat('calepinage', 'calepinage_design_context')
    reponse.data.chiffrage.marche = 'agricole'
    reponse.data.cible = { ...reponse.data.cible, panneaux: 7, kwc: 4.97, source: 'devis', refus: null,
      devis_agricole: { id: 77, reference: 'DEV-AGR-7' } }
    servirConceptionDevis(reponse)
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const carte = await waitFor(() => {
      const c = document.querySelector('[data-zone="pompage-outil-pose"]')
      expect(c).not.toBeNull()
      return c
    })
    expect(carte).toHaveTextContent('un outil de pose seulement')
    const eco = document.getElementById('rp9-reco-savings')
    expect(eco.closest('dl')).toHaveAttribute('hidden')
    expect(document.getElementById('rp9-reco-prod').parentElement).toHaveAttribute('hidden')
    expect(document.getElementById('rp9-reco-cover').parentElement).toHaveAttribute('hidden')
    expect(document.getElementById('rp9-cible-kwh')).toHaveAttribute('hidden')
    for (const id of ['rp9-reco-band', 'rp9-reco-why', 'rp9-reco-bifacial']) expect(document.getElementById(id)).toHaveAttribute('hidden')
    expect(document.getElementById('rp9-areas-total-savings').parentElement).toHaveAttribute('hidden')
    // La cible du devis agricole (servie par le serveur : 7 panneaux, source « devis ») est CELLE que reçoit l'atelier :
    // le mécanisme d'un devis vendu, avec le nombre servi — pas la cible de l'exemple.
    const devis = initRoofToolPro8.mock.calls[0][0].hydrate.devis
    expect(devis.cible.panneaux).toBe(7)
    expect([devis.cibleVendue, devis.origineCible]).toEqual([true, 'devis'])
    expect(within(carte).getByRole('link', { name: 'Ouvrir le devis agricole DEV-AGR-7' })).toHaveAttribute('href', '/ventes/devis/77')
  })

  it('ACAL1268 — un autre marché : les mêmes blocs, sans `hidden`, aucun renvoi', async () => {
    servirConceptionDevis()
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(document.getElementById('rp9-reco-savings').closest('dl')).not.toHaveAttribute('hidden')
    expect(document.getElementById('rp9-reco-prod').parentElement).not.toHaveAttribute('hidden')
    expect(document.getElementById('rp9-cible-kwh')).not.toHaveAttribute('hidden')
    for (const id of ['rp9-reco-band', 'rp9-reco-why', 'rp9-reco-bifacial']) expect(document.getElementById(id)).not.toHaveAttribute('hidden')
    expect(document.querySelector('[data-zone="pompage-outil-pose"]')).toBeNull()
  })

  it('ACAL778 — devis lié ⇒ l’option devisLie est vraie ; calepinage sans devis lié ⇒ fausse (même avec cibleVendue)', async () => {
    servirConceptionDevis()
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].devisLie).toBe(true)
    cleanup(); vi.clearAllMocks(); reinitialiserBoot()
    servirConceptionDevis(reponseContrat('calepinage', 'calepinage_design_context', 'exemple_sans_devis'))
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(initRoofToolPro8.mock.calls[0][0].devisLie).toBe(false)
  })

  // ACAL918 — l'option `demanderPlanSurface` : le contour tracé et la latitude de l'épingle partent au moteur.
  it('ACAL918 — demanderPlanSurface poste le contour tracé + sol.latitude_deg de l’épingle et rend la réponse du moteur', async () => {
    servirConceptionDevis()
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const { demanderPlanSurface } = initRoofToolPro8.mock.calls[0][0]
    expect(typeof demanderPlanSurface).toBe('function')
    calepinageApi.moteur.pose.mockResolvedValueOnce({ data: { total_modules: 132 } })
    const contourM = [[0, 0], [30, 0], [30, 22], [0, 22]]
    const reponse = await demanderPlanSurface({ id: 'sol-1', contourM, moduleLongM: 2.278, moduleCourtM: 1.134, moduleWc: 720, tiltDeg: 25 })
    expect(reponse).toEqual({ total_modules: 132 })
    const corps = calepinageApi.moteur.pose.mock.calls[0][0]
    expect(corps.demande.contour).toEqual(contourM)
    expect(corps.demande.surfaces[0].contour).toEqual(contourM)
    expect(corps.sol).toEqual({ latitude_deg: CTX_CAL.geometrie.pin.lat })
    // module absent ⇒ rien n'est envoyé : un motif, jamais une valeur inventée
    calepinageApi.moteur.pose.mockClear()
    await expect(demanderPlanSurface({ id: 'sol-2', contourM })).rejects.toThrow(/incomplet/)
    expect(calepinageApi.moteur.pose).not.toHaveBeenCalled()
  })

  // Correction fondateur 24/08 — le backend (PV17 + repli GPS) porte déjà le
  // pin ou son absence dans `geometrie.pin` : sans lui, l'écran le DIT.
  it('correction 24/08 — sans aucune position (geometrie.pin=null) : message discret affiché', async () => {
    const ctxSansPin = {
      data: {
        ...CTX_CAL,
        geometrie: { source: 'none', roof_layout: null, pin: null, outline: [] },
      },
    }
    servirConceptionDevis(ctxSansPin)

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('pv-sans-gps')).toHaveTextContent(
      'Pas de position GPS sur la fiche')
  })

  it('fondateur 18/08 — le bouton de retour du bandeau (ex-Fermer X) referme la fenêtre (retour SPA)', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))

    rendreDevis(DEVIS_ID)

    const fermer = await screen.findByTestId('cal-retour-liste') // Coque (22/11) : « ‹ Devis » du bandeau referme l'atelier
    expect(fermer).toBeInstanceOf(HTMLButtonElement)
    await userEvent.click(fermer)
    // R105-3 — le bouton mène où il le DIT (« ‹ Devis » → le devis) : `navigate(-1)` n'était qu'un Retour du navigateur,
    // qui revenait à l'étape précédente de l'atelier au lieu de le quitter.
    expect(fermer).toHaveTextContent('Devis')
    expect(navigateMock).toHaveBeenCalledWith(`/ventes/devis/${DEVIS_ID}`)
    expect(navigateMock).not.toHaveBeenCalledWith(-1)
  })

  it('R105-3 — « ‹ Calepinages » mène à la liste des calepinages, jamais un Retour du navigateur', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
    rendreCalepinage(CTX_CAL.calepinage.id)
    const retour = await screen.findByTestId('cal-retour-liste')
    expect(retour).toHaveTextContent('Calepinages')
    await userEvent.click(retour)
    expect(navigateMock).toHaveBeenCalledWith('/calepinage')
    expect(navigateMock).not.toHaveBeenCalledWith(-1)
  })

  it('R105-2 — brouillon d’avant un enregistrement fait ailleurs : proposé avec « le dossier a été modifié depuis », jamais purgé en silence', async () => {
    const id = CTX_CAL.calepinage.id
    const ancienne = `calepinage_brouillon:${id}:anonyme:${'0'.repeat(64)}`
    window.localStorage.setItem(ancienne, JSON.stringify({ layout: { version: 2, zones: [{ id: 'mon-travail' }] }, horodatage: '2026-10-01T09:00:00.000Z' }))
    try {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      rendreCalepinage(id)
      expect(await screen.findByTestId('cal-brouillon-perime')).toHaveTextContent(/le dossier a été modifié depuis/)
      expect(screen.getByTestId('cal-brouillon-bandeau').textContent).toMatch(/Brouillon non enregistré du 01\/10\/2026/)
      expect(screen.getByTestId('cal-brouillon-reprendre')).toHaveTextContent(/Reprendre mon brouillon sur la nouvelle version/)
      expect(screen.getByTestId('cal-brouillon-reprendre').textContent).toBe('Reprendre mon brouillon sur la nouvelle version') // téléphone — la date vit dans le titre, jamais sur le bouton
      expect(screen.getByTestId('cal-brouillon-detail')).toHaveTextContent(/il remplacera ce qui a été enregistré entre-temps/)
      expect(window.localStorage.getItem(ancienne)).not.toBeNull() // l'ouverture ne l'a pas retiré
      await userEvent.click(screen.getByTestId('cal-brouillon-ignorer')) // effacé parce que l'utilisateur l'a choisi
      expect(screen.queryByTestId('cal-brouillon-bandeau')).toBeNull()
      expect(window.localStorage.getItem(ancienne)).toBeNull()
      expect(calepinageApi.calepinages.effacerBrouillon).toHaveBeenCalledWith(String(id))
    } finally {
      window.localStorage.removeItem(ancienne)
    }
  })

  it('R105-5 — le bandeau dit ce que le brouillon contient ; « Effacer ce brouillon » demande confirmation', async () => {
    const id = CTX_CAL.calepinage.id
    const cle = `calepinage_brouillon:${id}:anonyme:${CTX_CAL.geometrie.empreinte_document}`
    const layout = { version: 2, zones: [{ id: 'z1', geometry: { panels: [{ cx: 0, cy: 0 }, { cx: 1, cy: 0 }] } }] }
    window.localStorage.setItem(cle, JSON.stringify({ layout, horodatage: '2026-10-05T09:00:00.000Z', etape: 'panneaux' }))
    try {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      rendreCalepinage(id)
      expect(await screen.findByTestId('cal-brouillon-resume')).toHaveTextContent('2 panneaux posés · étape Panneaux')
      confirmMock.mockClear()
      confirmMock.mockResolvedValueOnce(false) // « Garder le brouillon »
      await userEvent.click(screen.getByTestId('cal-brouillon-ignorer'))
      await waitFor(() => expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Effacer ce brouillon ?', confirmLabel: 'Effacer le brouillon', cancelLabel: 'Garder le brouillon',
        description: expect.stringMatching(/05\/10\/2026.*2 panneaux posés · étape Panneaux/),
      })))
      expect(screen.getByTestId('cal-brouillon-bandeau')).toBeTruthy()
      expect(window.localStorage.getItem(cle)).not.toBeNull()
      expect(calepinageApi.calepinages.effacerBrouillon).not.toHaveBeenCalled()
      await userEvent.click(screen.getByTestId('cal-brouillon-ignorer')) // confirmé (OUI par défaut du harnais)
      await waitFor(() => expect(screen.queryByTestId('cal-brouillon-bandeau')).toBeNull())
      expect(window.localStorage.getItem(cle)).toBeNull()
    } finally {
      window.localStorage.removeItem(cle)
    }
  })

  /* ACAL85 — une conception NON enregistrée ne se perd plus en silence :
     `useDirtyGuard` arme `beforeunload` et « Fermer » confirme d'abord. */
  describe('ACAL85 — garde de sortie de l’atelier', () => {
    const bootHydrate = () => initRoofToolPro8.mockImplementation((options) => {
      options?.onApiReady?.(apiBuilder())
      // Comme le constructeur réel : l'hydratation se termine APRÈS `onApiReady`.
      options?.onHydrationTerminee?.()
    })
    const beforeunloadArme = () => {
      const evenement = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(evenement)
      return evenement.defaultPrevented
    }

    it('mode devis, serializeLayout change → Fermer demande confirmation, beforeunload armé', async () => {
      servirConceptionDevis(
        reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      // AERR155 — la demande est la boîte de l'application (`confirmMock` du harnais), jamais window.confirm.
      const natif = vi.spyOn(window, 'confirm')
      confirmMock.mockClear()
      try {
        rendreDevis(DEVIS_ID)
        const fermer = await screen.findByTestId('cal-retour-liste') // Coque (22/11) : « ‹ Devis » du bandeau referme l'atelier
        // La référence est prise sur la scène HYDRATÉE.
        await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
        expect(beforeunloadArme()).toBe(false)

        // On retire 3 panneaux : la sérialisation change.
        fireEvent.pointerDown(document.body) // ACAL1661 — une vraie retouche suit un geste de l'utilisateur
        serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
        await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })

        confirmMock.mockResolvedValueOnce(false)
        await userEvent.click(fermer)
        await waitFor(() => expect(confirmMock).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Quitter sans enregistrer ?' })))
        expect(navigateMock).not.toHaveBeenCalled() // « Rester » : on reste

        // R105-3 — « Quitter » quitte : vers le devis que le bouton nomme, jamais l'étape précédente de l'atelier.
        await userEvent.click(fermer)
        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith(`/ventes/devis/${DEVIS_ID}`))
        expect(navigateMock).not.toHaveBeenCalledWith(-1)
        expect(natif).not.toHaveBeenCalled()
      } finally {
        natif.mockRestore()
      }
    })

    it('ACAL1661 — sans geste, ce que l’outil réécrit seul n’arme rien ; un geste puis une retouche, si (course comprise)', async () => {
      servirConceptionDevis(
        reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      rendreDevis(DEVIS_ID)
      await screen.findByTestId('cal-retour-liste')
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      // La pose se recalcule d'elle-même après l'ouverture : plus de deux sondages (1,5 s) sans geste, rien d'armé.
      serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
      await new Promise((r) => { setTimeout(r, 3300) })
      expect(beforeunloadArme()).toBe(false)
      // Le geste fige la référence d'avant lui ; la retouche qui le suit se voit.
      fireEvent.keyDown(document.body, { key: 'a' })
      expect(beforeunloadArme()).toBe(false)
      serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 12 }] })
      await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })
    }, 20000)

    it('ACAL1661 — tourner ou incliner la carte / la 3D n’est pas une modification ; une retouche après un vrai geste, si', async () => {
      servirConceptionDevis(reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      rendreDevis(DEVIS_ID)
      await screen.findByTestId('cal-retour-liste')
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      const carte = document.getElementById('rp9-map')
      fireEvent.pointerDown(carte, { button: 2 }) // clic droit glissé : MapLibre tourne / incline la vue
      fireEvent.pointerUp(carte, { button: 2 })
      fireEvent.pointerDown(document.getElementById('rp9-compass')) // la boussole remet le nord
      // L'outil se règle ensuite tout seul (pose recalculée) : rien n'est armé.
      serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
      await new Promise((r) => { setTimeout(r, 3300) })
      expect(beforeunloadArme()).toBe(false)
      fireEvent.keyDown(document.body, { key: 'a' })
      serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 12 }] })
      await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })
    }, 20000)

    /* ACAL1347 — le relevé (serializeLayout → empreinte : 111-150 ms à 500 modules) ne tourne ni pendant un glissé, ni quand
       rien n'a bougé ; l'avertissement et le brouillon restent exacts. Mutant : relevé à chaque tic (garde retirée) ⇒ rouge. */
    const attendre = (ms) => act(async () => { await new Promise((r) => { setTimeout(r, ms) }) })
    const RETOUCHE = { ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] }

    it('ACAL1347 — modifié puis relevé : « non enregistrées », beforeunload armé et brouillon écrit avec la retouche', async () => {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      rendreCalepinage(CTX_CAL.calepinage.id)
      const barre = await screen.findByTestId('cal-enregistrer-calepinage')
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      fireEvent.pointerDown(document.body)
      serializeLayout.mockReturnValue(RETOUCHE)
      fireEvent.pointerUp(document.body)
      await waitFor(() => expect(within(barre).getByTestId('cal-etat-enregistrement'))
        .toHaveTextContent('Modifications non enregistrées'), { timeout: 5000 })
      // La phrase s'affiche au rendu ; `useDirtyGuard` pose `beforeunload` dans l'effet qui le SUIT.
      await waitFor(() => expect(beforeunloadArme()).toBe(true))
      await waitFor(() => expect(calepinageApi.calepinages.envoyerBrouillon).toHaveBeenCalledWith(
        expect.anything(), expect.objectContaining({ layout: expect.objectContaining({ zones: RETOUCHE.zones }) })),
      { timeout: 10000 })
    }, 25000)

    it('ACAL1347 — glissé en cours : aucun serializeLayout (ni relevé ni brouillon) ; relâché : relevé, avertissement exact', async () => {
      isoler.lecteurs = true
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      rendreCalepinage(CTX_CAL.calepinage.id)
      const barre = await screen.findByTestId('cal-enregistrer-calepinage')
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      fireEvent.pointerDown(document.body)
      fireEvent.pointerMove(document.body, { buttons: 1 })
      serializeLayout.mockClear()
      serializeLayout.mockReturnValue(RETOUCHE)
      await attendre(4600) // trois tics du relevé (1,5 s) et un du sondage de brouillon (4 s)
      expect(serializeLayout).not.toHaveBeenCalled()
      expect(beforeunloadArme()).toBe(false)
      fireEvent.pointerUp(document.body)
      await waitFor(() => expect(within(barre).getByTestId('cal-etat-enregistrement'))
        .toHaveTextContent('Modifications non enregistrées'), { timeout: 5000 })
      expect(serializeLayout).toHaveBeenCalled()
    }, 25000)

    it('ACAL1347 — rien changé : serializeLayout n’est pas rappelé, ni sans geste ni une fois les effets d’un geste relevés', async () => {
      isoler.lecteurs = true; isoler.brouillon = true
      servirConceptionDevis(reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      rendreDevis(DEVIS_ID)
      await screen.findByTestId('cal-retour-liste')
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      await attendre(1600)
      serializeLayout.mockClear()
      await attendre(4600) // trois tics du relevé sans aucun geste
      expect(serializeLayout).not.toHaveBeenCalled()
      fireEvent.pointerDown(document.body)
      serializeLayout.mockReturnValue(RETOUCHE)
      fireEvent.pointerUp(document.body)
      await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })
      await attendre(10000) // les effets différés du geste (fenêtre de 10 s) sont relevés
      serializeLayout.mockClear()
      await attendre(4600)
      expect(serializeLayout).not.toHaveBeenCalled()
      expect(beforeunloadArme()).toBe(true)
    }, 40000)

    /* Lot 69 — « Voir » (bouton par pan de l'outil) consulte : le pan consulté entre dans le document (sa géométrie est
       relevée), rien n'est pourtant modifié. Mutant : écoute de « Voir » retirée ⇒ rouge. */
    it('Lot 69 — « Voir » un pan posé automatiquement : ni « non enregistrées » ni brouillon ; une retouche ensuite, si', async () => {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      const voir = document.body.appendChild(document.createElement('button'))
      voir.setAttribute('data-area-select', 'z1')
      voir.addEventListener('click', () => serializeLayout.mockReturnValue(RETOUCHE))
      try {
        rendreCalepinage(CTX_CAL.calepinage.id)
        const barre = await screen.findByTestId('cal-enregistrer-calepinage')
        await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
        await userEvent.click(voir) // geste complet : pointeur puis clic
        await attendre(9600) // six tics du relevé, deux du sondage de brouillon
        expect(beforeunloadArme()).toBe(false)
        expect(barre).not.toHaveTextContent('Modifications non enregistrées')
        expect(calepinageApi.calepinages.envoyerBrouillon).not.toHaveBeenCalled()
        fireEvent.pointerDown(document.body) // la retouche suit son propre geste (ACAL1347 : il rouvre le relevé)
        serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 12 }] })
        await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })
      } finally {
        voir.remove()
      }
    }, 40000)

    it('session expirée : la phrase part dès la reconnexion sur place, sans attendre le clic suivant', async () => {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockRejectedValue({ response: { status: 401, data: { detail: 'Token is invalid or expired' } } })
      bootHydrate()
      rendreCalepinage(CTX_CAL.calepinage.id)
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
      expect((await screen.findAllByText(/Votre session a expiré/)).length).toBeGreaterThan(0)
      act(() => emitSessionRestored())
      await waitFor(() => expect(screen.queryByText(/Votre session a expiré/)).toBeNull())
    })

    it('R105-6 — « Recharger » sur une scène modifiée : UNE seule confirmation, puis le rechargement sans celle du navigateur', async () => {
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockRejectedValue(
        { response: { status: 409, data: exempleContrat('calepinage', 'calepinage_layout_section', 'exemple_conflit_409') } })
      bootHydrate()
      rendreCalepinage(CTX_CAL.calepinage.id)
      await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
      fireEvent.pointerDown(document.body)
      serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
      await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })
      await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
      confirmMock.mockClear()
      await userEvent.click(await screen.findByTestId('cal-document-modifie-recharger'))
      await waitFor(() => expect(rechargerSansGardeMock).toHaveBeenCalledTimes(1))
      expect(confirmMock).toHaveBeenCalledTimes(1)
      expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Modifications non enregistrées', confirmLabel: 'Recharger quand même' }))
    })

    /* Constats 3, 4 et 10 — le brouillon PROPOSÉ (reconnu par son horodatage) n'est ni écrasé ni effacé sans le geste qui le
       vise, et le travail en cours reste rangé. `place` est l'unique place du serveur, tenue par les vrais appels de l'écran. */
    const ID = CTX_CAL.calepinage.id
    const CLE = `calepinage_brouillon:${ID}:anonyme:${CTX_CAL.geometrie.empreinte_document}`
    const PROPOSE = { layout: { version: 2, zones: [{ id: 'travail-propose' }] }, horodatage: '2026-10-05T09:00:00.000Z' }
    const COURANT = { ...LAYOUT, zones: [{ id: 'travail-courant', neededAuto: false, neededPanels: 9 }] }
    const ouvrirAvecPlace = async (place, { bandeau = true } = {}) => {
      isoler.brouillon = true
      calepinageApi.calepinages.brouillon.mockImplementation(async () => ({ data: place.v }))
      calepinageApi.calepinages.envoyerBrouillon.mockImplementation(async (_id, corps) => { place.v = corps; return { data: corps } })
      calepinageApi.calepinages.effacerBrouillon.mockImplementation(async () => { place.v = null; return { data: null } })
      calepinageApi.calepinages.designContext.mockResolvedValue(reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      rendreCalepinage(ID)
      if (bandeau) await screen.findByTestId('cal-brouillon-bandeau')
      await waitFor(() => expect(isoler.ticBrouillon).toBeTypeOf('function'))
    }
    const travailler = async (layout = COURANT) => {
      fireEvent.pointerDown(document.body)
      serializeLayout.mockReturnValue(layout)
      await act(async () => { isoler.ticBrouillon(); isoler.ticBrouillon() })
    }
    const rouvrir = async (place, options) => {
      cleanup(); reinitialiserBoot(); isoler.ticBrouillon = null; initRoofToolPro8.mockClear()
      await ouvrirAvecPlace(place, options)
    }
    const local = () => Object.values({ ...window.localStorage }).join('\n')
    const viderStockages = () => { window.localStorage.clear(); window.sessionStorage.clear(); calepinageApi.calepinages.brouillon.mockResolvedValue({ data: null }) }

    it('Constats 3 et 4 — travailler sans choisir garde le brouillon proposé ; « Effacer » n’efface que lui, le travail en cours reste rangé des deux côtés', async () => {
      const place = { v: { ...PROPOSE, base_empreinte: CTX_CAL.geometrie.empreinte_document } }
      window.localStorage.setItem(CLE, JSON.stringify(PROPOSE))
      try {
        await ouvrirAvecPlace(place)
        await travailler()
        expect(JSON.parse(window.localStorage.getItem(CLE)).layout.zones[0].id).toBe('travail-courant') // le filet du travail en cours
        expect(place.v.layout.zones[0].id).toBe('travail-courant')
        expect(local()).toContain('travail-propose')
        await userEvent.click(screen.getByTestId('cal-brouillon-ignorer'))
        await waitFor(() => expect(screen.queryByTestId('cal-brouillon-bandeau')).toBeNull())
        await attendre(50)
        expect(local()).not.toContain('travail-propose')
        expect(JSON.parse(window.localStorage.getItem(CLE)).layout.zones[0].id).toBe('travail-courant')
        expect(place.v?.layout.zones[0].id).toBe('travail-courant')
      } finally { viderStockages() }
    }, 20000)

    it('Constats 3 et 4 — travailler puis « Reprendre » : l’atelier repart du brouillon proposé, le travail en cours est proposé ensuite', async () => {
      const place = { v: null }
      window.localStorage.setItem(CLE, JSON.stringify(PROPOSE))
      try {
        await ouvrirAvecPlace(place)
        await travailler()
        await userEvent.click(screen.getByTestId('cal-brouillon-reprendre'))
        await waitFor(() => expect(rechargerSansGardeMock).toHaveBeenCalled())
        await rouvrir(place, { bandeau: false })
        expect(JSON.stringify(initRoofToolPro8.mock.calls[0][0].hydrate)).toContain('travail-propose')
        // La suite du brouillon repris le remplace ; le travail mis de côté, lui, reste.
        await travailler({ ...LAYOUT, zones: [{ id: 'suite-du-repris', neededAuto: false, neededPanels: 7 }] })
        expect(local()).toContain('suite-du-repris')
        expect(local()).toContain('travail-courant')
        expect(local()).not.toContain('travail-propose')
      } finally { viderStockages() }
    }, 20000)

    it('Constats 3 et 4 — brouillon du SEUL serveur : le premier geste puis un enregistrement ne le perdent pas, il est reproposé', async () => {
      const place = { v: { ...PROPOSE, base_empreinte: CTX_CAL.geometrie.empreinte_document } }
      try {
        await ouvrirAvecPlace(place)
        expect(local()).not.toContain('travail-propose') // ouvrir n'écrit rien
        await travailler()
        expect(place.v.layout.zones[0].id).toBe('travail-courant')
        expect(local()).toContain('travail-propose')
        calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue({ data: { inchange: false, version: 3 } })
        await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
        await waitFor(() => expect(screen.queryByTestId('cal-brouillon-bandeau')).toBeNull())
        await rouvrir(place)
        expect(screen.getByTestId('cal-brouillon-bandeau').textContent).toMatch(/05\/10\/2026/)
        expect(local()).not.toContain('travail-courant') // enregistré : plus de brouillon
      } finally { viderStockages() }
    }, 20000)

    it('Constat 10 — un brouillon local ancien ne cache pas celui, plus récent, d’un autre appareil ; l’ancien reste et est proposé à son tour', async () => {
      const place = { v: { layout: { version: 2, zones: [{ id: 'travail-du-telephone' }] }, horodatage: '2026-10-06T09:00:00.000Z', base_empreinte: CTX_CAL.geometrie.empreinte_document } }
      window.localStorage.setItem(CLE, JSON.stringify(PROPOSE))
      try {
        await ouvrirAvecPlace(place)
        await waitFor(() => expect(screen.getByTestId('cal-brouillon-bandeau').textContent).toMatch(/06\/10\/2026/))
        await userEvent.click(screen.getByTestId('cal-brouillon-ignorer'))
        await waitFor(() => expect(place.v).toBeNull())
        expect(local()).toContain('travail-propose')
        await rouvrir(place)
        expect(screen.getByTestId('cal-brouillon-bandeau').textContent).toMatch(/05\/10\/2026/)
      } finally { viderStockages() }
    }, 20000)

    it.each([['proposé', false], ['repris', true]])('Constat 10 — brouillon local plus récent (%s) : la copie plus ancienne du serveur n’est pas écrasée en silence par le premier geste', async (_nom, repris) => {
      const place = { v: { layout: { version: 2, zones: [{ id: 'travail-du-telephone' }] }, horodatage: '2026-10-04T09:00:00.000Z', base_empreinte: CTX_CAL.geometrie.empreinte_document } }
      window.localStorage.setItem(CLE, JSON.stringify(PROPOSE))
      try {
        await ouvrirAvecPlace(place)
        expect(screen.getByTestId('cal-brouillon-bandeau').textContent).toMatch(/05\/10\/2026/)
        if (repris) {
          await userEvent.click(screen.getByTestId('cal-brouillon-reprendre'))
          await waitFor(() => expect(rechargerSansGardeMock).toHaveBeenCalled())
          await rouvrir(place, { bandeau: false })
        }
        await attendre(50)
        await travailler()
        expect(place.v.layout.zones[0].id).toBe('travail-courant')
        expect(local()).toContain('travail-du-telephone')
      } finally { viderStockages() }
    }, 20000)

    it('Constat 6 — quitter l’atelier (Retour, lien interne) avant tout tic garde le dernier travail ; sans geste, rien', async () => {
      const place = { v: null }
      try {
        await ouvrirAvecPlace(place, { bandeau: false })
        serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'recalcul-de-l-outil' }] })
        cleanup()
        expect(window.localStorage.getItem(CLE)).toBeNull()
        serializeLayout.mockReturnValue(LAYOUT)
        await rouvrir(place, { bandeau: false })
        fireEvent.pointerDown(document.body)
        await attendre(5)
        serializeLayout.mockReturnValue(COURANT)
        cleanup()
        expect(JSON.parse(window.localStorage.getItem(CLE)).layout.zones[0].id).toBe('travail-courant')
        expect(place.v.layout.zones[0].id).toBe('travail-courant')
      } finally { viderStockages() }
    }, 20000)

    it('scène inchangée → Fermer sans confirmation, beforeunload désarmé', async () => {
      servirConceptionDevis(
        reponseContrat('calepinage', 'calepinage_design_context'))
      bootHydrate()
      const confirmer = vi.spyOn(window, 'confirm')
      try {
        rendreDevis(DEVIS_ID)
        const fermer = await screen.findByTestId('cal-retour-liste') // Coque (22/11) : « ‹ Devis » du bandeau referme l'atelier
        await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
        await userEvent.click(fermer)
        expect(confirmer).not.toHaveBeenCalled()
        expect(navigateMock).toHaveBeenCalledWith(`/ventes/devis/${DEVIS_ID}`)
        expect(beforeunloadArme()).toBe(false)
      } finally {
        confirmer.mockRestore()
      }
    })

    it('après un enregistrement réussi, plus aucune alerte', async () => {
      servirConceptionDevis(
        reponseContrat('calepinage', 'calepinage_design_context'))
      calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
        { data: { inchange: true, empreinte_document: CTX_CAL.geometrie.empreinte_document } })
      calepinageApi.calepinages.syncDevis.mockResolvedValue(
        { data: { inchange: true, avertissements: [] } })
      bootHydrate()
      const confirmer = vi.spyOn(window, 'confirm')
      try {
        rendreDevis(DEVIS_ID)
        const fermer = await screen.findByTestId('cal-retour-liste') // Coque (22/11) : « ‹ Devis » du bandeau referme l'atelier
        await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
        const modifie = { ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: CTX_CAL.cible.panneaux }] }
        fireEvent.pointerDown(document.body) // ACAL1661 — idem
        serializeLayout.mockReturnValue(modifie)
        await waitFor(() => expect(beforeunloadArme()).toBe(true), { timeout: 5000 })

        await userEvent.click(await screen.findByRole('button', { name: /Enregistrer la conception/ }))
        await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalled())
        await waitFor(() => expect(beforeunloadArme()).toBe(false))
        await userEvent.click(fermer)
        expect(confirmer).not.toHaveBeenCalled()
        expect(navigateMock).toHaveBeenCalledWith(`/ventes/devis/${DEVIS_ID}`)
      } finally {
        confirmer.mockRestore()
      }
    })
  })

  it('lecture seule : le MOTIF vient du serveur et le CTA renvoie vers la 3D', async () => {
    servirConceptionDevis({ data: CTX_RO })

    rendreDevis(DEVIS_ID)

    const bandeau = await screen.findByTestId('pv20-lecture-seule')
    // Le motif est affiché TEL QUEL — jamais rédigé côté écran.
    expect(bandeau).toHaveTextContent(CTX_RO.raison_lecture_seule)
    const cta = screen.getByRole('link', { name: 'Voir en 3D' })
    expect(cta).toHaveAttribute('href', `/ventes/devis/${DEVIS_ID}/3d`)
    // Le designer boote quand même (consultation), sans action d'enregistrement.
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /Enregistrer la conception/ })).toBeNull()
  })

  it('R2-20 : un 403 sur le design-context dit « pas d’accès », sans outil d’édition', async () => {
    calepinageApi.calepinages.depuisModele.mockResolvedValue({ data: { id: CTX_CAL.calepinage.id } })
    calepinageApi.calepinages.designContext.mockRejectedValue({ response: { status: 403 } })

    rendreDevis(DEVIS_ID)

    expect(await screen.findByTestId('cal-acces-refuse'))
      .toHaveTextContent('Vous n’avez pas accès à ce calepinage.')
    expect(screen.queryByText(/réessayez/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(initRoofToolPro8).not.toHaveBeenCalled()
  })

  it('ACAL1246 : un 404 sur le design-context dit « introuvable », sans outil d’édition (comme le 403)', async () => {
    calepinageApi.calepinages.depuisModele.mockResolvedValue({ data: { id: CTX_CAL.calepinage.id } })
    calepinageApi.calepinages.designContext.mockRejectedValue({ response: { status: 404 } })

    rendreDevis(DEVIS_ID)

    expect(await screen.findByTestId('cal-introuvable'))
      .toHaveTextContent('Ce calepinage n’existe pas, ou vous n’y avez pas accès (les techniciens voient les calepinages de leurs visites).') // P89-4
    expect(screen.getByRole('link', { name: 'Retour aux calepinages' })).toHaveAttribute('href', '/calepinage')
    expect(screen.queryByTestId('cal-acces-refuse')).toBeNull()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(initRoofToolPro8).not.toHaveBeenCalled()
  })

  it('devis introuvable : message FR, aucun boot du builder', async () => {
    calepinageApi.calepinages.depuisModele.mockRejectedValue({ response: { status: 404 } })

    rendreDevis(999)

    expect(await screen.findByRole('alert')).toHaveTextContent('Devis introuvable.')
    expect(initRoofToolPro8).not.toHaveBeenCalled()
  })

  it('PV75 — étude bancable rangée : projette pr → `options.bankable`', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))
    ventesApi.getDevisById.mockResolvedValueOnce({
      data: {
        etude_params: {
          simulation: {
            pr: {
              p50_kwh: 71800, p90_kwh: 58300, performance_ratio: 0.812,
              loss_breakdown: { temperature: 8.0, soiling: 3.0, shading: 4.2 },
            },
          },
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(ventesApi.getDevisById).toHaveBeenCalledWith(String(DEVIS_ID))
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.bankable).toEqual({
      p50_kwh: 71800, p90_kwh: 58300, performance_ratio: 0.812,
      loss_breakdown: { temperature: 8.0, soiling: 3.0, shading: 4.2 },
    })
  })

  it('PV75 — devis complet indisponible (erreur réseau) : boot inchangé, `bankable` null', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))
    ventesApi.getDevisById.mockRejectedValueOnce(new Error('réseau'))

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.bankable).toBeNull()
    // Le boot n'est jamais bloqué par l'échec de cet appel best-effort.
    expect(screen.queryByTestId('pv20-lecture-seule')).toBeNull()
  })
})

/* L-MAP (fondateur 26/08/2026 : « i want it visible on the map in the 3D
   layouter ») — le contour dessiné par le client, visible sur la carte du
   calepinage, dans les DEUX modes (lead direct, devis via
   `geometrie.contour_client`). Fixture réelle (carré ≈ 20 m à Casablanca,
   ordre d'axes de `Lead.roof_outline`) — MÊME contour que
   `ToitClientOverlay.test.jsx` / `TraceToitClient.test.jsx`. */
const CONTOUR_CLIENT = [
  [33.589, -7.603],
  [33.589, -7.602784],
  [33.58918, -7.602784],
  [33.58918, -7.603],
]

describe('ToitureDesign — L-MAP : le toit dessiné par le client, visible sur la carte', () => {
  it('mode devis — un contour_client présent affiche le calque + le bouton de bascule', async () => {
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: { ...CTX_CAL.geometrie, contour_client: CONTOUR_CLIENT },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('rp9-toit-client')).toHaveTextContent(
      'Toit dessiné par le client')
    expect(screen.getByTestId('rp9-toit-client-toggle')).toBeInTheDocument()
    // L-MAP — le calque GÉO-RÉFÉRENCÉ du builder reçoit le MÊME contour.
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.referenceContour).toEqual(CONTOUR_CLIENT)
  })

  it('mode devis — le calque montre le contour du CLIENT, pas celui déjà édité du layout', async () => {
    // `outline` (le layout du devis, déjà retouché) diffère de `contour_client`
    // (le dessin d'origine du lead) : le calque doit rester fidèle au SECOND,
    // jamais confondu avec le calepinage courant.
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: {
          ...CTX_CAL.geometrie,
          outline: [[10, 10], [10, 11], [11, 11]],
          contour_client: CONTOUR_CLIENT,
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const options = initRoofToolPro8.mock.calls[0][0]
    // Le builder continue de recevoir le contour COURANT du layout, inchangé
    // (seed de la zone éditable — hydrate.devis.geometrie.roof_outline).
    expect(options.hydrate.devis.geometrie.roof_outline).toEqual(
      [[10, 10], [10, 11], [11, 11]])
    // Le calque GÉO-RÉFÉRENCÉ (referenceContour) porte le contour du CLIENT,
    // PAS celui déjà édité du layout — les deux options divergent volontairement.
    expect(options.referenceContour).toEqual(CONTOUR_CLIENT)
    expect(options.referenceContour).not.toEqual(options.hydrate.devis.geometrie.roof_outline)
    // La légende, elle, montre le contour du CLIENT (4 sommets, pas 3).
    const polygone = (await screen.findByTestId('rp9-toit-client'))
      .querySelector('.rp9-toit-client-polygone')
    expect(polygone.getAttribute('points').trim().split(/\s+/)).toHaveLength(4)
  })

  it('mode devis — sans contour_client (devis muet, comportement actuel) : aucun calque, aucun bouton', async () => {
    servirConceptionDevis({
      data: { ...CTX_CAL, geometrie: { ...CTX_CAL.geometrie, contour_client: [] } },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByTestId('rp9-toit-client')).toBeNull()
    expect(screen.queryByTestId('rp9-toit-client-toggle')).toBeNull()
    // Le contrat (devis_design_context.json) rend `contour_client: []` par
    // défaut, jamais `null` — mais l'écran le passe par le MÊME
    // `contourExploitable` que la légende/bascule (revue adversariale 26/08,
    // Finding A) avant de le transmettre au builder : `[]` n'est pas
    // exploitable, donc `null` part au builder, jamais le tableau vide brut.
    expect(initRoofToolPro8.mock.calls[0][0].referenceContour).toBeNull()
  })

  it('mode lead — un roof_outline exploitable affiche le calque, la bascule le masque puis le remontre', async () => {
    const lead = {
      id: 88, nom: 'Alaoui', prenom: 'Youssef', ville: 'Casablanca',
      telephone: '0600000000', roof_point: { lat: 33.5, lng: -7.6 },
      roof_outline: CONTOUR_CLIENT, bill_kwh: 7200,
      repere_toit: { pin: { lat: 33.5, lng: -7.6 }, source: 'roof_point', contour_utilisable: true },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(88)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    // L-MAP — le calque GÉO-RÉFÉRENCÉ du builder reçoit le MÊME contour brut
    // que la légende (lead.roof_outline, sans conversion côté écran).
    expect(initRoofToolPro8.mock.calls[0][0].referenceContour).toEqual(CONTOUR_CLIENT)
    expect(await screen.findByTestId('rp9-toit-client')).toBeInTheDocument()
    const bascule = screen.getByTestId('rp9-toit-client-toggle')
    expect(bascule).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(bascule)
    expect(screen.queryByTestId('rp9-toit-client')).toBeNull()
    expect(bascule).toHaveAttribute('aria-pressed', 'false')
    // La MÊME bascule pilote le calque carte du builder (pas seulement la légende).
    expect(setReferenceContourVisible).toHaveBeenLastCalledWith(false)

    await userEvent.click(bascule)
    expect(await screen.findByTestId('rp9-toit-client')).toBeInTheDocument()
    expect(bascule).toHaveAttribute('aria-pressed', 'true')
    expect(setReferenceContourVisible).toHaveBeenLastCalledWith(true)
  })

  // FINDING A (revue adversariale 26/08) — deux prédicats qui prétendaient
  // être « la même règle » ne l'étaient pas : normaliserContour (ERP)
  // accepte la forme objet ET borne lat/lng ; referenceContourRing
  // (builder) n'acceptait que la forme tableau et ne bornait rien, ET
  // `referenceContour` partait vers le builder SANS passer par le même
  // filtre que la légende/bascule. Ces deux tests verrouillent le correctif
  // au niveau de l'écran (le pendant apps/web vit dans referenceContourLMap.test.ts).
  it('FINDING A (i) — roof_outline en forme objet {lat,lng} affiche AUSSI le calque, MÊME règle que normaliserContour', async () => {
    const contourObjet = [
      { lat: 33.589, lng: -7.603 },
      { lat: 33.589, lng: -7.602784 },
      { lat: 33.58918, lng: -7.602784 },
      { lat: 33.58918, lng: -7.603 },
    ]
    const lead = {
      id: 91, nom: 'Bennis', prenom: 'Amal', ville: 'Rabat',
      telephone: '0622222222', roof_point: null, roof_outline: contourObjet,
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(91)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('rp9-toit-client')).toBeInTheDocument()
    expect(screen.getByTestId('rp9-toit-client-toggle')).toBeInTheDocument()
    // Avant le correctif : le calque carte restait vide (referenceContourRing
    // ne comprenait que la forme tableau). Le contour part maintenant TEL
    // QUEL — c'est le builder (referenceContourRing) qui sait désormais le lire.
    expect(initRoofToolPro8.mock.calls[0][0].referenceContour).toEqual(contourObjet)
  })

  it('FINDING A (ii) — roof_outline majoritairement hors bornes lat/lng : aucune bascule, RIEN transmis au builder', async () => {
    // 2 sommets hors bornes sur 4 → il n'en reste que 2 d'exploitables pour
    // normaliserContour (qui exige ≥ 3) : le contour ENTIER est refusé, comme
    // la fiche lead le refuserait déjà (règle inchangée, PR #568).
    const contourHorsBornes = [
      [999, -7.603], // lat hors bornes
      [33.589, 999], // lng hors bornes
      [33.58918, -7.602784],
      [33.58918, -7.603],
    ]
    const lead = {
      id: 92, nom: 'Fahmi', prenom: 'Nadia', ville: 'Fès',
      telephone: '0633333333', roof_point: null, roof_outline: contourHorsBornes,
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(92)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByTestId('rp9-toit-client')).toBeNull()
    expect(screen.queryByTestId('rp9-toit-client-toggle')).toBeNull()
    // Jamais transmis tel quel : un contour que l'écran refuse déjà ne doit
    // JAMAIS dessiner un polygone orphelin, sans bascule pour le masquer.
    expect(initRoofToolPro8.mock.calls[0][0].referenceContour).toBeNull()
  })

  // O3 (revue adversariale 26/08) — un clic PENDANT le boot (builder pas
  // encore prêt : `onApiReady` non appelé) ne doit pas être perdu : dès que
  // le builder devient prêt, l'état COURANT de la bascule doit lui être
  // rejoué.
  it('O3 — un clic sur la bascule PENDANT le boot est rattrapé dès que le builder devient prêt', async () => {
    let onApiReadyDiffere = null
    initRoofToolPro8.mockImplementationOnce((options) => {
      // NE PAS appeler onApiReady tout de suite : simule un builder encore
      // en train de booter (chargement de la carte/des tuiles).
      onApiReadyDiffere = options.onApiReady
    })
    const lead = {
      id: 88, nom: 'Alaoui', prenom: 'Youssef', ville: 'Casablanca',
      telephone: '0600000000', roof_point: { lat: 33.5, lng: -7.6 },
      roof_outline: CONTOUR_CLIENT, bill_kwh: 7200,
      repere_toit: { pin: { lat: 33.5, lng: -7.6 }, source: 'roof_point', contour_utilisable: true },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(88)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    // Le toggle existe déjà (posé dès que le lead est chargé), le builder,
    // lui, n'est PAS encore prêt (onApiReady différé ci-dessus).
    const bascule = await screen.findByTestId('rp9-toit-client-toggle')
    await userEvent.click(bascule)
    expect(bascule).toHaveAttribute('aria-pressed', 'false')
    // Rien à appeler : builderApi.current est encore null.
    expect(setReferenceContourVisible).not.toHaveBeenCalled()

    // Le builder devient prêt APRÈS le clic.
    onApiReadyDiffere({ serializeLayout, snapshot, setReferenceContourVisible })

    // L'état voulu (masqué) est rejoué dès que l'API arrive — pas perdu.
    await waitFor(() =>
      expect(setReferenceContourVisible).toHaveBeenCalledWith(false))
  })

  it('mode lead — sans contour (lead antérieur au 21/08, comportement actuel) : aucun calque, aucun bouton', async () => {
    const lead = {
      id: 90, nom: 'Idrissi', prenom: 'Sara', ville: '',
      telephone: '', roof_point: null, roof_outline: null,
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(90)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByTestId('rp9-toit-client')).toBeNull()
    expect(screen.queryByTestId('rp9-toit-client-toggle')).toBeNull()
    expect(initRoofToolPro8.mock.calls[0][0].referenceContour).toBeNull()
  })

})

/* PV21 — la boucle de finalisation du mode devis : resynchronisation des lignes
   sur le calepinage, « aucun changement », et le geste « Réviser (v2) » quand le
   client a déjà la version sous les yeux. */
describe('ToitureDesign — PV21 / ACAL37 : enregistrer la conception', () => {
  async function ouvrirModifiable() {
    servirConceptionDevis()
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: false, version: 5, empreinte_document: 'c'.repeat(64) } })
    rendreDevis(DEVIS_ID)
    return screen.findByRole('button', { name: /Enregistrer la conception/ })
  }

  it('range la conception sur le calepinage, envoie la 3D du calepinage, puis resynchronise le devis', async () => {
    snapshot.mockReturnValue('data:image/png;base64,QUJD')
    calepinageApi.calepinages.envoyerImage.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.syncDevis.mockResolvedValue({
      data: { inchange: false, lignes_ajoutees: 0, avertissements: [] },
    })

    const bouton = await ouvrirModifiable()
    await userEvent.click(bouton)

    await waitFor(() => expect(calepinageApi.calepinages.syncDevis)
      .toHaveBeenCalledWith(String(CTX_CAL.calepinage.id), {}))
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel)
      .toHaveBeenCalledWith(String(CTX_CAL.calepinage.id), LAYOUT,
        CTX_CAL.geometrie.empreinte_document, // T4-U4-027 — l'écran dit lui-même les refus ; ACAL1905 — délai 60 s
        { suppressErrorToast: true, silencieuxExpiration: true, timeout: 60000 })
    // L'aperçu va sur le CALEPINAGE (jamais `roof-image` du devis).
    expect(calepinageApi.calepinages.envoyerImage).toHaveBeenCalledTimes(1)
    expect(api.post).not.toHaveBeenCalled()
    // L'ancien écrivain du mode devis n'est plus jamais appelé.
    expect(ventesApi.syncDevisLayout).not.toHaveBeenCalled()
    expect(ventesApi.shareLinkDevis).not.toHaveBeenCalled()
    expect(ventesApi.reviserDevis).not.toHaveBeenCalled()
  })

  it('même calepinage : « Aucun changement », le devis est quand même resynchronisé', async () => {
    servirConceptionDevis()
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, empreinte_document: CTX_CAL.geometrie.empreinte_document } })
    calepinageApi.calepinages.syncDevis.mockResolvedValue(
      { data: { inchange: true, avertissements: [] } })
    rendreDevis(DEVIS_ID)
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer la conception/ }))

    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith('Aucun changement'))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalled())
    expect(api.post).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.envoyerImage).not.toHaveBeenCalled()
    expect(ventesApi.shareLinkDevis).not.toHaveBeenCalled()
  })

  it('l’atelier d’un devis porté par une variante enregistre la variante', async () => {
    // ACON80 (D-ACON-2) — le devis B (second devis actif du lead) est porté par une
    // VARIANTE du calepinage lié au devis A : pas de redirection « révisé », le
    // contexte est lu avec `?devis=`, l'enregistrement va sur la variante (jamais
    // le calepinage), puis la resynchro vise B.
    const ctxVariante = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_variante')
    const devisB = ctxVariante.variante.devis
    const calepinageId = ctxVariante.calepinage.id
    calepinageApi.calepinages.depuisModele.mockResolvedValue(
      { data: { id: calepinageId, devis: { id: CTX_CAL.calepinage.devis, reference: 'DEV-A' } } })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: ctxVariante })
    calepinageApi.calepinages.modifierVariante.mockResolvedValue({ data: { id: ctxVariante.variante.id } })
    calepinageApi.calepinages.syncDevis.mockResolvedValue(
      { data: { inchange: false, avertissements: [] } })

    rendreDevis(devisB)
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer la conception/ }))

    await waitFor(() => expect(calepinageApi.calepinages.syncDevis)
      .toHaveBeenCalledWith(String(calepinageId), { devis: devisB }))
    expect(calepinageApi.calepinages.designContext)
      .toHaveBeenCalledWith(String(calepinageId), { devis: devisB })
    expect(calepinageApi.calepinages.modifierVariante)
      .toHaveBeenCalledWith(String(calepinageId), ctxVariante.variante.id, { roof_layout: LAYOUT })
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.envoyerImage).not.toHaveBeenCalled()
    expect(toastInfo).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
    // Le rail (écrivains `layout/section/` de C1) est monté en LECTURE SEULE.
    expect(await screen.findByTestId('cal-atelier-panneaux')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-allees-calepinage')).toBeNull()
  })

  it('409 révisable : encart « Réviser (v2) » → nouvelle version puis sa conception', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue({
      response: {
        status: 409,
        data: {
          detail: 'Devis déjà envoyé au client — créez une révision (v2).',
          revision_possible: true,
        },
      },
    })
    ventesApi.reviserDevis.mockResolvedValue({ data: { id: 777, reference: 'DEV-2026-777' } })

    const bouton = await ouvrirModifiable()
    await userEvent.click(bouton)

    const encart = await screen.findByTestId('pv21-reviser')
    // Le motif affiché est celui du SERVEUR, jamais rédigé côté écran.
    expect(encart).toHaveTextContent('Devis déjà envoyé au client — créez une révision (v2).')

    await userEvent.click(screen.getByRole('button', { name: 'Réviser (nouvelle version)' }))
    await waitFor(() => expect(ventesApi.reviserDevis)
      .toHaveBeenCalledWith(String(DEVIS_ID)))
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/777/design')
  })

  it('409 document clos : bandeau de lecture seule, aucune révision proposée', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue({
      response: {
        status: 409,
        data: {
          detail: 'Devis accepté — aucune révision de calepinage possible.',
          revision_possible: false,
        },
      },
    })

    const bouton = await ouvrirModifiable()
    await userEvent.click(bouton)

    const bandeau = await screen.findByTestId('cal-conflit-lecture-seule')
    expect(bandeau).toHaveTextContent('Devis accepté — aucune révision de calepinage possible.')
    expect(screen.queryByTestId('pv21-reviser')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Réviser (nouvelle version)' })).toBeNull()
  })
})

/* PV86 — trois demandes fondateur sur l'écran de conception : (1) le bloc
   facture disparaît en mode devis (dimensionnement imposé par le devis, la
   facture y est redondante).
   L-SECT (fondateur 24/08/2026) — les points (2) « lien client permanent frappé
   au chargement » et (3) « choix WhatsApp proposition / PDF seul » sont
   SUPPRIMÉS : cet écran ne frappe plus aucun ShareLink et n'envoie plus rien.
   L'envoi vit dans la fiche lead (onglet Devis → « Envoyer au client »), le
   seul endroit où le niveau, l'OTP et les sections se choisissent — un lien
   frappé ici partait toujours aux DÉFAUTS. Les tests remplaçants pinnent
   l'ABSENCE de mint et le renvoi vers la fiche. */
describe('ToitureDesign — PV86 / L-SECT : plus aucun envoi depuis l’outil 3D', () => {
  it('bloc facture retiré en mode devis (le dimensionnement vient du devis, pas de la facture)', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))
    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByLabelText(/Facture d'électricité/)).toBeNull()
    // Les deux ids que le builder interroge via `$()` (roofPro11/dom.ts) sont
    // gardés partout (`?.`) : absents du DOM, ils ne cassent pas l'init.
    expect(document.getElementById('rp9-bill')).toBeNull()
    expect(document.getElementById('rp9-bill-kwh')).toBeNull()
  })

  it('au chargement, AUCUN ShareLink n’est frappé et aucun panneau d’envoi n’apparaît', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    // Ouvrir l'outil 3D ne doit RIEN publier : avant L-SECT, le boot mintait
    // un lien public sans que personne ne l'ait demandé, et toujours aux
    // réglages par défaut (ni niveau, ni sections).
    expect(ventesApi.shareLinkDevis).not.toHaveBeenCalled()
    expect(ventesApi.whatsappPreviewDevis).not.toHaveBeenCalled()
    expect(screen.queryByText('Prêt à envoyer')).toBeNull()
    expect(screen.queryByText('Conception enregistrée')).toBeNull()
    expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Copier le lien' })).toBeNull()
    // Le bouton d'action, lui, est bien là : rien d'autre n'a bougé.
    expect(await screen.findByRole('button', { name: /Enregistrer la conception/ }))
      .toBeInTheDocument()
    expect(ventesApi.syncDevisLayout).not.toHaveBeenCalled()
  })
})

describe('ToitureDesign — mode lead GOLDEN (inchangé par PV20)', () => {
  it('charge le lead + la config carte et hydrate `hydrate.lead`', async () => {
    const lead = LEAD_88
    simulerApiLead(api)

    rendreEcranLead(88)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(api.get).toHaveBeenCalledWith('/crm/leads/88/')
    expect(api.get).toHaveBeenCalledWith('/ventes/roof-config/')
    // Le mode lead n'appelle JAMAIS design-context.
    expect(ventesApi.getDevisDesignContext).not.toHaveBeenCalled()

    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.maptilerKey).toBe('k-lead')
    expect(options.hydrate.devis).toBeUndefined()
    expect(options.hydrate.lead).toEqual({
      roof_point: lead.roof_point,
      roof_outline: lead.roof_outline,
      contour_utilisable: true,
      bill_kwh: 7200,
      fullName: 'Alaoui Youssef',
      phone: '0600000000',
      city: 'Casablanca',
    })

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Lead 88')
    expect(screen.getByRole('button',
      { name: /^Générer le devis$/ })).toBeInTheDocument()
    // ACAL335 — rien n'est envoyé ni préparé par ce bouton : ni son libellé
    // ni son aide ne promettent un envoi au client ou un lien client.
    const blocGenerer = screen.getByRole('button', { name: /^Générer le devis$/ }).parentElement
    expect(blocGenerer.textContent).not.toMatch(/envoyer au client|lien client/)
    expect(blocGenerer).toHaveTextContent('l’envoi se fait depuis la fiche lead')
    expect(screen.queryByTestId('pv20-lecture-seule')).toBeNull()
    // Une épingle publique existe déjà : pas de message GPS.
    expect(screen.queryByTestId('pv-sans-gps')).toBeNull()
  })
})

// ── Correction fondateur 24/08 — repli GPS de la fiche lead ────────────────
describe('ToitureDesign — mode lead : repli GPS de la fiche (correction 24/08)', () => {
  it('sans roof_point mais avec gps_lat/gps_lng : hydrate.lead.roof_point vient du repère servi', async () => {
    const lead = {
      id: 89, nom: 'Bennani', prenom: 'Amine', ville: 'Marrakech',
      telephone: '0611111111', roof_point: null, roof_outline: null,
      gps_lat: '31.629472', gps_lng: '-8.008889',
      repere_toit: { pin: { lat: 31.629472, lng: -8.008889 }, source: 'gps', contour_utilisable: false },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(89)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.hydrate.lead.roof_point).toEqual({ lat: 31.629472, lng: -8.008889 })
    // Une position réelle existe (via le GPS) : pas de message « sans GPS ».
    expect(screen.queryByTestId('pv-sans-gps')).toBeNull()
  })

  it('mode lead hydrate sur le GPS corrigé : épingle A ignorée, contour inutilisable non semé', async () => {
    // ACAL251 — le serveur retient B (GPS corrigé hors du contour R) :
    // `roof_point` = B, R ne part PAS en graine éditable (seulement en calque).
    const contour = [[33.5, -7.6], [33.5, -7.599], [33.501, -7.599], [33.501, -7.6]]
    const lead = {
      id: 94, nom: 'Tazi', prenom: 'Nadia', ville: 'Casablanca',
      telephone: '0655555555', roof_point: { lat: 33.5005, lng: -7.5995 },
      roof_outline: contour, gps_lat: '33.6', gps_lng: '-7.7',
      repere_toit: { pin: { lat: 33.6, lng: -7.7 }, source: 'gps', contour_utilisable: false },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(94)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.hydrate.lead.roof_point).toEqual({ lat: 33.6, lng: -7.7 })
    expect(options.hydrate.lead.roof_outline).toBeNull()
    expect(options.hydrate.lead.contour_utilisable).toBe(false)
    // Aucune note « calepinage automatique » : rien n'a été semé.
    expect(screen.queryByTestId('rp9-calepinage-auto-note')).toBeNull()
  })

  it('sans roof_point ni GPS : la carte reste au niveau Maroc, message discret affiché', async () => {
    const lead = {
      id: 90, nom: 'Idrissi', prenom: 'Sara', ville: '',
      telephone: '', roof_point: null, roof_outline: null,
      gps_lat: null, gps_lng: null,
      repere_toit: { pin: null, source: null, contour_utilisable: false },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(90)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.hydrate.lead.roof_point).toBeNull()
    expect(await screen.findByTestId('pv-sans-gps')).toHaveTextContent(
      'Pas de position GPS sur la fiche')
  })
})

// ── WIR227/QJ25 — contour OSM du bâtiment épinglé, hydraté dans l'atelier ──
describe('ToitureDesign — mode lead : contour OSM (WIR227/QJ25)', () => {
  it('roof_outline vide + épingle présente : hydrate.lead.roof_outline reçoit le polygone OSM', async () => {
    const lead = {
      id: 91, nom: 'Zahra', prenom: 'Kenza', ville: 'Rabat',
      telephone: '0622222222', roof_point: { lat: 34.02, lng: -6.83 },
      roof_outline: null,
      repere_toit: { pin: { lat: 34.02, lng: -6.83 }, source: 'roof_point', contour_utilisable: false },
    }
    const polygon = [{ lat: 34.02, lng: -6.83 }, { lat: 34.021, lng: -6.83 }, { lat: 34.021, lng: -6.831 }]
    api.get.mockImplementation((url) => {
      if (url === '/crm/leads/91/roof-footprint/') {
        return Promise.resolve({ data: { polygon, source: 'osm' } })
      }
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(91)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(api.get).toHaveBeenCalledWith('/crm/leads/91/roof-footprint/')
    const options = initRoofToolPro8.mock.calls[0][0]
    // Fable review — le serveur renvoie des points {lat,lng} (roof_detect.py)
    // mais le CONTRAT de l'atelier (roofPro11/prefill.ts hydrateFromLead)
    // exige des PAIRES [lat,lng] : `Array.isArray(p)` y filtre silencieusement
    // tout sommet qui n'en est pas un. `toEqual(polygon)` (forme {lat,lng})
    // aurait laissé passer un bug où TOUS les sommets sont éliminés — on
    // affirme donc la forme PAIRE réellement reçue par le builder.
    expect(options.hydrate.lead.roof_outline).toEqual([
      [34.02, -6.83], [34.021, -6.83], [34.021, -6.831],
    ])
    expect(options.hydrate.lead.roof_outline.every(
      (v) => Array.isArray(v) && v.length === 2)).toBe(true)
    // Le tracé manuel n'est jamais cassé : aucun message d'absence affiché.
    expect(screen.queryByTestId('pv-contour-osm-absent')).toBeNull()
  })

  it('aucun bâtiment trouvé : le builder boote quand même, message serveur + relance manuelle affichés', async () => {
    const lead = {
      id: 92, nom: 'Fassi', prenom: 'Omar', ville: 'Fès',
      telephone: '0633333333', roof_point: { lat: 34.04, lng: -5.0 },
      roof_outline: null,
      repere_toit: { pin: { lat: 34.04, lng: -5.0 }, source: 'roof_point', contour_utilisable: false },
    }
    const message = 'Aucun bâtiment trouvé à cet emplacement — tracez le contour manuellement.'
    api.get.mockImplementation((url) => {
      if (url === '/crm/leads/92/roof-footprint/') {
        return Promise.resolve({ data: { polygon: [], source: 'osm', message } })
      }
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(92)

    // Le builder boote MALGRÉ l'absence de contour : tracé manuel disponible.
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const options = initRoofToolPro8.mock.calls[0][0]
    expect(options.hydrate.lead.roof_outline).toBeNull()
    expect(await screen.findByTestId('pv-contour-osm-absent')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Relancer la détection du contour' })).toBeInTheDocument()
  })

  it('lead avec roof_outline déjà posé : aucun appel roof-footprint (jamais écrasé)', async () => {
    const lead = {
      id: 93, nom: 'Amrani', prenom: 'Hind', ville: 'Tanger',
      telephone: '0644444444', roof_point: { lat: 35.77, lng: -5.8 },
      roof_outline: [{ lat: 35.77, lng: -5.8 }],
      repere_toit: { pin: { lat: 35.77, lng: -5.8 }, source: 'roof_point', contour_utilisable: false },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })

    rendreEcranLead(93)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(api.get).not.toHaveBeenCalledWith('/crm/leads/93/roof-footprint/')
  })
})

/* AP-F2 (fondateur 26/08/2026) — le calepinage 3D place déjà les panneaux
   AUTOMATIQUEMENT depuis le contour client (applyHydration / applyDevisHydration,
   repli lead-like) — cette note dit explicitement au commercial que ce qu'il voit
   vient d'un SEMIS automatique, jamais d'un calepinage qu'il a lui-même vérifié, et
   le bouton « Recommencer » lui permet de repartir du tracé client. */
describe('ToitureDesign — AP-F2 : note « calepinage automatique » + redo depuis le tracé client', () => {
  function leadAvecContour(id = 88) {
    return {
      id, nom: 'Alaoui', prenom: 'Youssef', ville: 'Casablanca',
      telephone: '0600000000', roof_point: { lat: 33.5, lng: -7.6 },
      roof_outline: CONTOUR_CLIENT, bill_kwh: 7200,
      repere_toit: { pin: { lat: 33.5, lng: -7.6 }, source: 'roof_point', contour_utilisable: true },
    }
  }

  function rendreLead(id) {
    const lead = leadAvecContour(id)
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })
    return rendreEcranLead(id)
  }

  it('mode lead — un contour exploitable affiche la note et le bouton de reprise', async () => {
    rendreLead(88)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('rp9-calepinage-auto-note')).toHaveTextContent(
      'Calepinage automatique depuis le tracé client — à vérifier')
    expect(screen.getByTestId('rp9-recommencer-trace-client')).toBeInTheDocument()
  })

  it('mode devis — un roof_layout AVEC zones (calepinage déjà enregistré par un commercial) : aucune note, jamais recouvert', async () => {
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: {
          ...CTX_CAL.geometrie,
          contour_client: CONTOUR_CLIENT,
          roof_layout: { version: 2, zones: [{ id: 'z1' }] },
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByTestId('rp9-calepinage-auto-note')).toBeNull()
    expect(screen.queryByTestId('rp9-recommencer-trace-client')).toBeNull()
  })

  it('mode devis — un roof_layout SANS zone + un contour exploitable : la note apparaît', async () => {
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: {
          ...CTX_CAL.geometrie,
          contour_client: CONTOUR_CLIENT,
          roof_layout: { version: 2, zones: [] },
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('rp9-calepinage-auto-note')).toBeInTheDocument()
  })

  /* Lot 66 (H813-1) — une surface de pose (champ au sol) sans pan : le document
     est déjà posé, il n'y a rien d'automatique à signaler. */
  it('mode devis — un roof_layout à surface de pose seule + un contour exploitable : pas de note', async () => {
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: {
          ...CTX_CAL.geometrie,
          contour_client: CONTOUR_CLIENT,
          roof_layout: {
            version: 2,
            zones: [],
            poseSurfaces: [{ id: 'champ-1', kind: 'sol', engine: { modules: 24 } }],
          },
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByTestId('rp9-calepinage-auto-note')).toBeNull()
  })

  it('cliquer « Recommencer depuis le tracé client » appelle la méthode dédiée de l’API du builder', async () => {
    rendreLead(88)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const bouton = await screen.findByTestId('rp9-recommencer-trace-client')
    await userEvent.click(bouton)
    expect(recommencerDepuisTraceClient).toHaveBeenCalledTimes(1)
  })

  /* AP2 — un devis créé AUTOMATIQUEMENT à l'arrivée du lead porte la zone du client
     DANS son layout (apps/ventes/services.zone_toit_depuis_contour) : `zones` n'est
     donc plus vide alors que PERSONNE n'a validé ce calepinage. Le serveur
     l'estampille `_origine_calepinage: 'contour_client'` — c'est ce marqueur, et non
     l'absence de zones, qui fait foi. Sans lui, la note se serait tue exactement sur
     le cas qu'elle existe pour signaler. */
  it('mode devis — un layout AUTO estampillé porte la note MÊME avec des zones', async () => {
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: {
          ...CTX_CAL.geometrie,
          contour_client: CONTOUR_CLIENT,
          roof_layout: {
            version: 2,
            zones: [{ id: 'area-1', vertices: [] }],
            _origine_calepinage: 'contour_client',
          },
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('rp9-calepinage-auto-note')).toBeInTheDocument()
    expect(screen.getByTestId('rp9-recommencer-trace-client')).toBeInTheDocument()
  })

  it('mode devis — layout AUTO estampillé mais tracé du lead effacé : la note reste, le bouton disparaît', async () => {
    servirConceptionDevis({
      data: {
        ...CTX_CAL,
        geometrie: {
          ...CTX_CAL.geometrie,
          contour_client: [],
          roof_layout: {
            version: 2,
            zones: [{ id: 'area-1', vertices: [] }],
            _origine_calepinage: 'contour_client',
          },
        },
      },
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('rp9-calepinage-auto-note')).toBeInTheDocument()
    // Le bouton relit `opts.referenceContour` (le contour CLIENT) : sans lui il
    // serait inerte, donc il n'est pas proposé.
    expect(screen.queryByTestId('rp9-recommencer-trace-client')).toBeNull()
  })
})

/* VT13 (fondateur 10/09/2026) — LA PHOTO RÉELLE DU TOIT DANS L'ATELIER.
   L'atelier lit la porte VT12 (`crmApi.getLeadPhotoToit`) et drape l'image
   calée en visite terrain SOUS le contour, dans SA vue de travail — pas dans
   un aperçu à côté. Les mocks reproduisent EXACTEMENT la forme du serveur
   (`apps/crm/contract_samples/lead_photo_toit.json`) : {visite_id, url,
   texture_calage}, les trois clés à null quand il n'y a rien à montrer. */
const CALAGE_TOIT = {
  visite_id: 7,
  url: '/api/django/visites/visites/7/photo-toit/',
  texture_calage: { coins: CONTOUR_CLIENT },
}

describe('ToitureDesign — VT13 : la photo réelle du toit sous le tracé', () => {
  function rendreLeadAvecContour() {
    const lead = {
      id: 88, nom: 'Alaoui', prenom: 'Youssef', ville: 'Casablanca',
      telephone: '0600000000', roof_point: { lat: 33.5, lng: -7.6 },
      roof_outline: CONTOUR_CLIENT, bill_kwh: 7200,
      repere_toit: { pin: { lat: 33.5, lng: -7.6 }, source: 'roof_point', contour_utilisable: true },
    }
    api.get.mockImplementation((url) => {
      if (url.startsWith('/crm/leads/')) return Promise.resolve({ data: lead })
      if (url === '/ventes/roof-config/') {
        return Promise.resolve({ data: { available: true, maptilerKey: 'k-lead' } })
      }
      return Promise.reject(new Error(`URL inattendue ${url}`))
    })
    return rendreEcranLead(88)
  }

  it('drape la photo calée sous le contour, et la bascule la masque', async () => {
    crmApi.getLeadPhotoToit.mockResolvedValue({ data: CALAGE_TOIT })
    rendreLeadAvecContour()

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(crmApi.getLeadPhotoToit).toHaveBeenCalledWith('88')
    const calque = await screen.findByTestId('photo-toit-overlay')
    expect(calque.getAttribute('data-visite-id')).toBe('7')
    // Le contour du client reste dessiné — la photo est SOUS lui, pas à sa place.
    expect(screen.getByTestId('rp9-toit-client')
      .querySelector('.rp9-toit-client-polygone')).toBeTruthy()

    const bascule = screen.getByTestId('rp9-photo-toit-toggle')
    expect(bascule).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(bascule)
    expect(screen.queryByTestId('photo-toit-overlay')).toBeNull()
    // Masquer la photo ne masque PAS le tracé (deux calques, deux bascules).
    expect(screen.getByTestId('rp9-toit-client')).toBeInTheDocument()
  })

  it('R5D-N2 — sans `crm_voir` (Technicien), la photo du lead n\'est jamais demandée', async () => {
    crmApi.getLeadPhotoToit.mockResolvedValue({ data: CALAGE_TOIT })
    const { store } = await import('../../store')
    const espion = vi.spyOn(store, 'getState').mockReturnValue({ auth: { permissions: ['calepinage_voir', 'visites_voir'], user: { id: 9 } } })
    try {
      rendreLeadAvecContour()
      await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
      await new Promise((r) => setTimeout(r, 50))
      expect(crmApi.getLeadPhotoToit).not.toHaveBeenCalled()
      expect(screen.queryByTestId('rp9-photo-toit-toggle')).toBeNull()
    } finally { espion.mockRestore() }
  })

  it('sans visite validée (les trois clés nulles), ni photo ni bascule', async () => {
    crmApi.getLeadPhotoToit.mockResolvedValue({
      data: { visite_id: null, url: null, texture_calage: null },
    })
    rendreLeadAvecContour()

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    await waitFor(() => expect(crmApi.getLeadPhotoToit).toHaveBeenCalled())
    expect(screen.queryByTestId('photo-toit-overlay')).toBeNull()
    expect(screen.queryByTestId('rp9-photo-toit-toggle')).toBeNull()
    // Le tracé du client, lui, reste affiché exactement comme avant VT13.
    expect(await screen.findByTestId('rp9-toit-client')).toBeInTheDocument()
  })
})

/* ============================================================================
   CALX22x câblage — le calque « Électrique » du panneau (CALX221) DOIT piloter
   la couche 3D du constructeur, jamais `mapDraw.setLayerState` (qui ne connaît
   pas cet identifiant et rend `false`, sans rien basculer). Le routage vit dans
   le gestionnaire `onChange` de `PanneauCalques` (ToitureDesign.jsx, ~l.2093).
   ========================================================================== */
describe('ToitureDesign — le calque « Électrique » route vers SA couche, jamais le setLayerState général', () => {
  it('la bascule « Électrique » appelle `electrique.setLayerState`, jamais le setLayerState générique', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))
    const setLayerStateGenerique = vi.fn(() => false)
    const electriqueSetLayerState = vi.fn(() => true)
    initRoofToolPro8.mockImplementationOnce((options) => {
      options?.onApiReady?.({
        serializeLayout, snapshot, setReferenceContourVisible, recommencerDepuisTraceClient,
        setLayerState: setLayerStateGenerique,
        calquesDisponibles: () => [],
        electrique: {
          idCalque: 'electrique',
          calqueDisponible: () => true,
          setLayerState: electriqueSetLayerState,
          etatCalque: () => ({ visible: true, opacite: 1 }),
        },
      })
    })

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const bascule = await screen.findByTestId('pc-visible-electrique')
    // L'ouverture du panneau annonce déjà l'état de chaque calque à l'hôte
    // (useEffect de PanneauCalques) : on efface ce bruit avant l'assertion.
    setLayerStateGenerique.mockClear()
    electriqueSetLayerState.mockClear()

    await userEvent.click(bascule)

    expect(electriqueSetLayerState).toHaveBeenCalledWith('electrique', { visible: false, opacite: 1 })
    expect(setLayerStateGenerique).not.toHaveBeenCalled()
  })
})

/* ============================================================================
   CALX129 — PLEIN ÉCRAN DE LA SCÈNE 3D, RÉVERSIBLE, SANS REBOOT.
   ----------------------------------------------------------------------------
   Ce que ce test tient : la bascule cible `.rp9-map-wrap` (jamais `#rp9-map` :
   le builder ne cherche que ses propres id) ; `initRoofToolPro8` n'est PAS
   rappelé par la bascule (le builder n'est ni démonté ni ré-amorcé) ; l'aspect
   du rendu (`#rp9-map`) suit le conteneur dans les deux états ; navigateur
   sans API Fullscreen ⇒ repli CSS, même réversibilité (MÊME mécanique que
   `Vue2DPlan.jsx`, `__tests__/vue2d_plan.test.jsx`).
   ========================================================================== */
describe('CALX129 — plein écran de la scène 3D', () => {
  it('ACAL950 — la puce porte `rp9-carte-puce` (haut-gauche, sous la boussole) et plus `right-3 top-3`', async () => {
    servirConceptionDevis(reponseContrat('calepinage', 'calepinage_design_context'))
    rendreDevis(DEVIS_ID)
    const puce = await screen.findByTestId('rp9-plein-ecran-toggle')
    expect(puce.classList.contains('rp9-carte-puce')).toBe(true)
    for (const ancienne of ['right-3', 'top-3', 'absolute']) expect(puce.classList.contains(ancienne)).toBe(false)
    // Toujours DANS le conteneur passé en plein écran (CALX129) : cliquable en plein écran.
    expect(screen.getByTestId('rp9-map-wrap').contains(puce)).toBe(true)
  })

  it('ACAL954 — « Terminer le tracé » et « Annuler le dernier point » sont DANS la carte, ids inchangés', async () => {
    servirConceptionDevis(reponseContrat('calepinage', 'calepinage_design_context'))
    rendreDevis(DEVIS_ID)
    const wrap = await screen.findByTestId('rp9-map-wrap')
    for (const id of ['rp9-finish', 'rp9-undo-point']) {
      const bouton = document.getElementById(id)
      expect(bouton, id).not.toBeNull()
      expect(wrap.contains(bouton), id).toBe(true)
      expect(bouton.classList.contains('rp9-carte-puce'), id).toBe(true)
    }
    expect(document.querySelectorAll('#rp9-finish')).toHaveLength(1)
  })

  it('bascule sans ré-initialiser le builder, l’aspect du rendu suit le conteneur', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))

    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const appelsAvant = initRoofToolPro8.mock.calls.length

    const wrap = screen.getByTestId('rp9-map-wrap')
    // Un vrai navigateur pose `document.fullscreenElement` à la demande et le
    // relâche à la sortie : la doublure suit la MÊME vérité, jamais l'inverse.
    const requestFullscreen = vi.fn().mockImplementation(() => {
      Object.defineProperty(document, 'fullscreenElement', { value: wrap, configurable: true })
      return Promise.resolve()
    })
    const exitFullscreen = vi.fn().mockImplementation(() => {
      Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
      return Promise.resolve()
    })
    wrap.requestFullscreen = requestFullscreen
    document.exitFullscreen = exitFullscreen

    await userEvent.click(screen.getByTestId('rp9-plein-ecran-toggle'))

    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('rp9-map-wrap').dataset.pleinEcran).toBe('1')
    // L'aspect du rendu (`#rp9-map`) suit la bascule : plus de hauteur figée.
    expect(document.getElementById('rp9-map').className).toContain('h-full')
    expect(document.getElementById('rp9-map').className).not.toContain('h-[56vh]')
    // Aucun ré-amorçage : toujours le même nombre d'appels au builder.
    expect(initRoofToolPro8).toHaveBeenCalledTimes(appelsAvant)

    await userEvent.click(screen.getByTestId('rp9-plein-ecran-toggle'))

    expect(exitFullscreen).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('rp9-map-wrap').dataset.pleinEcran).toBe('0')
    expect(document.getElementById('rp9-map').className).toContain('h-[56vh]')
    expect(initRoofToolPro8).toHaveBeenCalledTimes(appelsAvant)
  })

  it('sortie par Échap suivie sans clic (le navigateur quitte de lui-même)', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())

    const wrap = screen.getByTestId('rp9-map-wrap')
    wrap.requestFullscreen = vi.fn().mockImplementation(() => {
      Object.defineProperty(document, 'fullscreenElement', { value: wrap, configurable: true })
      return Promise.resolve()
    })

    await userEvent.click(screen.getByTestId('rp9-plein-ecran-toggle'))
    expect(screen.getByTestId('rp9-map-wrap').dataset.pleinEcran).toBe('1')

    // Échap : le navigateur quitte le plein écran DE LUI-MÊME (le document ne
    // porte plus l'élément) puis émet `fullscreenchange` — jamais un clic.
    await act(async () => {
      Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
      document.dispatchEvent(new Event('fullscreenchange'))
    })
    expect(screen.getByTestId('rp9-map-wrap').dataset.pleinEcran).toBe('0')
  })

  it('navigateur sans API Fullscreen ⇒ repli plein cadre, toujours réversible', async () => {
    servirConceptionDevis(
      reponseContrat('calepinage', 'calepinage_design_context'))
    rendreDevis(DEVIS_ID)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())

    const wrap = screen.getByTestId('rp9-map-wrap')
    wrap.requestFullscreen = undefined

    await userEvent.click(screen.getByTestId('rp9-plein-ecran-toggle'))
    expect(screen.getByTestId('rp9-map-wrap').dataset.pleinEcran).toBe('1')

    await userEvent.click(screen.getByTestId('rp9-plein-ecran-toggle'))
    expect(screen.getByTestId('rp9-map-wrap').dataset.pleinEcran).toBe('0')
  })
})

/* ACAL209 — le mode lead ne lit plus les mesures de visite passées en query
   params (pente/orientation/longueur/largeur) : elles n'avaient aucun effet
   persistant. Le bureau d'études ouvre le module Calepinage (onglet
   « Reprise de la visite »), qui lit le relevé du serveur. */
describe('ToitureDesign — mode lead sans mesures en query params (ACAL209)', () => {
  it('le mode lead ignore les query params de mesures', async () => {
    simulerApiLead(api)
    render(
      <MemoryRouter initialEntries={['/devis-design/88?visite=1&pente=15&orientation=sud&longueur=12&largeur=8']}>
        <Routes>
          <Route path="/devis-design/:id" element={<ToitureDesign />} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(screen.queryByTestId('pv-mesures-visite-terrain')).toBeNull()
    expect(screen.queryByText(/Mesures de la visite terrain/)).toBeNull()
    expect(screen.queryByText(/pente 15°/)).toBeNull()
  })
})
/* ACAL1661 — OUVRIR un calepinage enregistré puis VISITER ses onglets sans geste ne le dit jamais « modifié ». */
describe('ACAL1661 — visite des onglets sans geste', () => {
  const CLE_EXPERT = 'calepinage.mode_expert.anonyme'
  afterEach(() => { window.localStorage.removeItem(CLE_EXPERT) })

  it('ACAL1661 — ouverture puis onglets Batterie, Documents, Résultats sans geste ⇒ « Enregistré à HH:MM » inchangé, rien écrit', async () => {
    window.localStorage.setItem(CLE_EXPERT, '1') // tous les onglets du rail sont à l'écran
    isoler.brouillon = true // Lot 69 — le sondage du brouillon (4 s) se déclenche à la main : la durée réelle du cas ne décide plus
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue({ data: { versions: { derniere_le: new Date().toISOString() } } })
    rendreCalepinage(CTX_CAL.calepinage.id)
    const barre = await screen.findByTestId('cal-enregistrer-calepinage')
    const etat = () => within(barre).getByTestId('cal-etat-enregistrement')
    await waitFor(() => expect(etat()).toHaveTextContent(/^Enregistré à \d{2}:\d{2}$/))
    const avant = etat().textContent
    await waitFor(() => expect(serializeLayout).toHaveBeenCalled())
    // Étape Résultats (onglets Production, Batterie) puis étape Documents : l'étape est une navigation, l'onglet est cliqué.
    for (const [etape, nom] of [['resultats', /^Batterie$/], ['documents', /^Documents$/], ['resultats', /^Production$/]]) {
      await userEvent.click(screen.getByTestId(`cal-etape-${etape}`))
      await userEvent.click(await screen.findByRole('tab', { name: nom }))
      await waitFor(() => expect(screen.getByRole('tab', { name: nom })).toHaveAttribute('aria-selected', 'true'))
      // L'outil réécrit la pose / les kWh tout seul pendant la visite (après le premier clic d'onglet) : pas une modification.
      serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
    }
    // Plus de deux sondages (1,5 s) après la dernière visite.
    await new Promise((r) => { setTimeout(r, 3300) })
    // Deux sondages : un changement ne s'écrit qu'au second tic où il est stable, un seul ne prouverait rien.
    act(() => { isoler.ticBrouillon() })
    act(() => { isoler.ticBrouillon() })
    expect(etat()).toHaveTextContent(/^Enregistré à \d{2}:\d{2}$/)
    expect(etat().textContent).toBe(avant)
    expect(within(barre).queryByRole('button')).toBeNull() // D-ACAL-180 : aucun bouton tant que rien n'a changé
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.envoyerBrouillon).not.toHaveBeenCalled()
  }, 60000)
})

/* ACAL2078 — le bouton « Générer le devis » du HAUT : le refus du serveur se dit en français depuis LUI (rendu réel de la page,
   clic réel), pas seulement depuis le bouton du bas (AtelierPanneaux.test.jsx / BoutonDevis). Un 500 dont le corps est une page
   HTML : la phrase du serveur en panne, jamais le corps brut ; le clic de la barre hors Documents ouvre Documents puis lance. */
describe('ACAL2078 — erreur de génération en français depuis le bouton du haut', () => {
  it.each([
    ['depuis Documents', '?onglet=documents'],
    ['depuis une autre étape (Panneaux)', '?onglet=panneaux'],
  ])('ACAL2078 — 500 à la génération, clic réel sur « Générer le devis » du haut %s : la phrase en français, aucun corps brut', async (_nom, recherche) => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, version: null } })
    calepinageApi.calepinages.genererDevis.mockRejectedValue(
      { response: { status: 500, data: '<html><body>Internal Server Error</body></html>' } })
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))

    rendreCalepinage(CTX_CAL.calepinage.id, recherche)
    const haut = await screen.findByTestId('cal-generer-devis-haut', {}, { timeout: 15_000 })
    await screen.findByTestId('cal-generer-devis', {}, { timeout: 15_000 })
    await waitFor(() => expect(screen.getByTestId('cal-generer-devis')).toBeEnabled(), { timeout: 15_000 })
    await userEvent.click(haut)

    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1), { timeout: 15_000 })
    expect(await screen.findByText(MESSAGE_DEVIS_ERREUR_SERVEUR, {}, { timeout: 10_000 })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Internal Server Error|<html/)
    expect(screen.queryByTestId('cal-devis-cree')).toBeNull()
  }, 60000)
})

/* ACAL2137 / R47-5 (rejeu 12) — après le 201, « Générer le devis » redevenait cliquable 1 à 1,4 s avant « Devis à jour » :
   la relecture de l'agrégat ne rendait pas de promesse et la phase tombait au `finally`. Vrai bouton, vraie relecture
   (`calepinages.get` tenue en suspens) : occupé tant que l'agrégat relu ne porte pas le devis créé. Mutant : retirer
   `attendreRelecture` ⇒ le bouton du bas redevient libre pendant la relecture ⇒ rouge. */
describe('ACAL2137 — « Générer le devis » reste occupé jusqu’à la relecture qui porte le devis créé', () => {
  it('ACAL2137 / R47-5 — 201 reçu, relecture en vol : les deux boutons restent occupés ; agrégat relu avec le devis : libérés', async () => {
    const lie = reponseContrat('calepinage', 'calepinage_design_context')
    // Avant le devis, le contexte n'en porte aucun (le haut dit « Générer ») ; après le 201 il le porte (« Resynchroniser »).
    calepinageApi.calepinages.designContext.mockResolvedValue(
      { ...lie, data: { ...lie.data, calepinage: { ...lie.data.calepinage, devis_lie: null } } })
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, version: null } })
    const vide = reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide')
    calepinageApi.calepinages.get.mockResolvedValue(vide)
    let rendreRelecture
    calepinageApi.calepinages.genererDevis.mockImplementation(async () => {
      calepinageApi.calepinages.designContext.mockResolvedValue(lie)
      calepinageApi.calepinages.get.mockImplementation(() => new Promise((ok) => { rendreRelecture = ok }))
      return { status: 201, data: { devis: 77, reference: 'DEV-77' } }
    })

    rendreCalepinage(CTX_CAL.calepinage.id, '?onglet=documents')
    const haut = await screen.findByTestId('cal-generer-devis-haut', {}, { timeout: 15_000 })
    await waitFor(() => expect(screen.getByTestId('cal-generer-devis')).toBeEnabled(), { timeout: 15_000 })
    await userEvent.click(haut)
    await waitFor(() => expect(rendreRelecture).toBeTypeOf('function'), { timeout: 15_000 })
    await act(async () => { await new Promise((r) => setTimeout(r, 300)) })
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
    expect(screen.getByTestId('cal-generer-devis')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeDisabled()
    expect(screen.getByTestId('cal-generer-devis-haut')).toHaveTextContent(/…$/) // ACAL2078 : l'état en cours du haut tient, même libellé que le bas
    expect(screen.getByTestId('cal-generer-devis-haut').textContent).toBe(screen.getByTestId('cal-generer-devis').textContent)

    await act(async () => {
      rendreRelecture({ ...vide, data: { ...vide.data, devis: { id: 77, reference: 'DEV-77', statut: 'brouillon' } } })
    })
    await waitFor(() => expect(screen.queryByTestId('cal-generer-devis')?.getAttribute('aria-busy') ?? null).toBeNull(),
      { timeout: 5_000 })
  }, 60000)
})

/* ACAL2112 / R48-2 — « pan déjà en place » n'arrivait qu'après l'enregistrement et l'envoi (3 à 4 s), puis disparaissait au
   rechargement. Le motif est servi avec l'agrégat (`devis_refus_connu`) : les deux boutons sont désactivés et le disent dès
   l'ouverture, sans aucun envoi. Mutant : ne plus lire la clé ⇒ les boutons sont actifs ⇒ rouge. */
describe('ACAL2112 — le refus « panneaux déjà en place » est dit avant tout envoi', () => {
  it('ACAL2112 / R48-2 — à l’ouverture : motif en haut et en bas, boutons désactivés, rien envoyé ; scène retouchée : bouton rendu', async () => {
    const motif = 'Les 4 panneaux posés sont déjà en place (pan existant : « Toit nord ») : il n\'y a aucun panneau neuf à chiffrer.'
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    const vide = reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide')
    calepinageApi.calepinages.get.mockResolvedValue({ ...vide, data: { ...vide.data, devis_refus_connu: motif } })
    calepinageApi.calepinages.genererDevis.mockClear()
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockClear()

    rendreCalepinage(CTX_CAL.calepinage.id, '?onglet=documents')
    expect(await screen.findByTestId('cal-devis-refus-connu', {}, { timeout: 15_000 })).toHaveTextContent(motif)
    expect(await screen.findByTestId('cal-devis-refus-connu-haut', {}, { timeout: 15_000 })).toHaveTextContent(motif)
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeDisabled()
    await userEvent.click(screen.getByTestId('cal-generer-devis-haut'))
    expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()

    act(() => publierPoseModifiee(CTX_CAL.calepinage.id, true))
    await waitFor(() => expect(screen.getByTestId('cal-generer-devis')).toBeEnabled(), { timeout: 15_000 })
    expect(screen.queryByTestId('cal-devis-refus-connu')).toBeNull()
    act(() => publierPoseModifiee(CTX_CAL.calepinage.id, false))
  }, 60000)
})

/* Lot 69 (cloud 5) — le chemin d'enregistrement de l'atelier. Le serveur simulé applique LA règle du vrai : une écriture
   complète dont le jeton n'est plus celui du document rangé est refusée (409 `document_modifie`), rien n'est écrit. */
const DETAIL_MODIFIE = 'La conception a été modifiée ailleurs : rechargez avant d’enregistrer.'
const OUVERTURE = CTX_CAL.geometrie.empreinte_document
const DU_COLLEGUE = 'b'.repeat(64)
const poseDe = (n) => ({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: n }] })
const contexteServi = (empreinte) => ({ data: { ...CTX_CAL, geometrie: { ...CTX_CAL.geometrie, empreinte_document: empreinte } } })
function serveurDuDocument() {
  const ecrire = calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel
  const serveur = { jeton: OUVERTURE, document: null, ecritures: 0 }
  calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))
  calepinageApi.calepinages.designContext.mockImplementation(async () => contexteServi(serveur.jeton))
  ecrire.mockReset()
  ecrire.mockImplementation(async (_id, layout, jeton) => {
    if (jeton !== serveur.jeton) {
      throw { response: { status: 409, data: { code: 'document_modifie', detail: DETAIL_MODIFIE } } }
    }
    serveur.ecritures += 1
    serveur.jeton = String(serveur.ecritures).repeat(64)
    serveur.document = layout
    return { data: { inchange: false, version: serveur.ecritures, empreinte_document: serveur.jeton } }
  })
  return { ecrire, serveur }
}
const modifierLaPose = (n) => {
  fireEvent.pointerDown(document.body)
  serializeLayout.mockReturnValue(poseDe(n))
}
const boutonEnregistrer = () => screen.findByRole('button', { name: /Enregistrer le calepinage/ }, { timeout: 8000 })
const revenirEnLigne = () => act(async () => { window.dispatchEvent(new Event('online')) })

describe('Lot 69 — le jeton d’écriture est celui du document à l’écran, jamais celui d’une relecture', () => {
  it('un collègue enregistre, le réseau revient (contexte relu), A enregistre : refus « modifiée ailleurs », le travail du collègue reste', async () => {
    const { ecrire, serveur } = serveurDuDocument()
    rendreCalepinage(CTX_CAL.calepinage.id)
    await boutonEnregistrer()
    modifierLaPose(9)
    Object.assign(serveur, { jeton: DU_COLLEGUE, document: 'travail du collègue' })
    const lectures = calepinageApi.calepinages.designContext.mock.calls.length
    await revenirEnLigne()
    await waitFor(() => expect(calepinageApi.calepinages.designContext.mock.calls.length).toBeGreaterThan(lectures))
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(1))
    expect(ecrire.mock.calls[0][2]).toBe(OUVERTURE)
    expect(await screen.findByTestId('cal-document-modifie')).toHaveTextContent(DETAIL_MODIFIE)
    expect(serveur.document).toBe('travail du collègue')
  }, 30_000)

  it('un collègue enregistre entre l’écriture de A et sa relecture : l’écriture suivante de A porte le jeton rendu à A, refusée', async () => {
    const { ecrire, serveur } = serveurDuDocument()
    rendreCalepinage(CTX_CAL.calepinage.id)
    await boutonEnregistrer()
    modifierLaPose(9)
    calepinageApi.calepinages.designContext.mockImplementation(async () => {
      if (serveur.ecritures === 1) Object.assign(serveur, { jeton: DU_COLLEGUE, document: 'travail du collègue' })
      return contexteServi(serveur.jeton)
    })
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.document).toBe('travail du collègue'))
    await screen.findAllByText(/Conception enregistrée/)
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    expect(ecrire.mock.calls[1][2]).toBe('1'.repeat(64)) // l'empreinte RENDUE par la première écriture
    expect(await screen.findByTestId('cal-document-modifie')).toBeInTheDocument()
    expect(serveur.document).toBe('travail du collègue')
  }, 30_000)
})

describe('Lot 69 — un enregistrement « inchangé » ne touche pas au brouillon proposé', () => {
  it('brouillon proposé, rien de modifié, « Enregistrer » : bandeau, copie locale et copie serveur restent', async () => {
    const id = CTX_CAL.calepinage.id
    const cle = `calepinage_brouillon:${id}:anonyme:${OUVERTURE}`
    const brouillon = JSON.stringify({ layout: { version: 2, zones: [{ id: 'mon-travail' }] }, horodatage: '2026-10-05T09:00:00.000Z' })
    window.localStorage.setItem(cle, brouillon)
    try {
      const { ecrire } = serveurDuDocument()
      ecrire.mockResolvedValue({ data: { inchange: true, version: null, empreinte_document: OUVERTURE } })
      rendreCalepinage(id)
      expect(await screen.findByTestId('cal-brouillon-bandeau', {}, { timeout: 8000 })).toBeTruthy()
      await userEvent.click(await boutonEnregistrer())
      await waitFor(() => expect(toastInfo).toHaveBeenCalledWith('Aucun changement'))
      expect(window.localStorage.getItem(cle)).toBe(brouillon)
      expect(calepinageApi.calepinages.effacerBrouillon).not.toHaveBeenCalled()
      expect(screen.getByTestId('cal-brouillon-bandeau')).toBeTruthy()
    } finally {
      window.localStorage.removeItem(cle)
    }
  }, 30_000)
})

const PANNE_RESEAU = { code: 'ERR_NETWORK', message: 'Network Error' }
describe('Lot 69 — le renvoi au retour du réseau', () => {
  it('atelier d’une VARIANTE : la même écriture est rejouée sur la variante, jamais sur le calepinage principal', async () => {
    const ctxVariante = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_variante')
    const id = ctxVariante.calepinage.id
    const { ecrire } = serveurDuDocument()
    const { depuisModele, designContext, modifierVariante, syncDevis } = calepinageApi.calepinages
    depuisModele.mockResolvedValue({ data: { id, devis: { id: CTX_CAL.calepinage.devis, reference: 'DEV-A' } } })
    designContext.mockImplementation(async () => ({ data: ctxVariante }))
    syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    modifierVariante.mockReset()
    modifierVariante.mockRejectedValueOnce(PANNE_RESEAU).mockResolvedValue({ data: { id: ctxVariante.variante.id } })

    rendreDevis(ctxVariante.variante.devis)
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer la conception/ }, { timeout: 8000 }))
    expect(await screen.findByText(/envoi automatique au retour du réseau/)).toBeInTheDocument()
    await revenirEnLigne()
    await screen.findAllByText(/enregistrée au retour du réseau/)
    expect(ecrire).not.toHaveBeenCalled()
    expect(modifierVariante).toHaveBeenCalledTimes(2)
    expect(modifierVariante.mock.calls[1]).toEqual(modifierVariante.mock.calls[0])
  }, 30_000)

  // Une panne au premier envoi ; la suite répond selon la règle du serveur.
  const ouvrirPuisPanne = async () => {
    const { ecrire, serveur } = serveurDuDocument()
    ecrire.mockRejectedValueOnce(PANNE_RESEAU)
    rendreCalepinage(CTX_CAL.calepinage.id)
    await boutonEnregistrer()
    modifierLaPose(9)
    await userEvent.click(await boutonEnregistrer())
    expect(await screen.findByText(/envoi automatique au retour du réseau/)).toBeInTheDocument()
    return { ecrire, serveur }
  }

  it('panne, enregistrement réussi à la main, puis « online » : aucun 3e envoi, aucun « modifiée ailleurs »', async () => {
    const { ecrire, serveur } = await ouvrirPuisPanne()
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.ecritures).toBe(1))
    await screen.findAllByText(/Conception enregistrée/)
    await revenirEnLigne()
    await act(async () => { await new Promise((r) => setTimeout(r, 300)) })
    expect(ecrire).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('cal-document-modifie')).toBeNull()
    expect(serveur.document).toEqual(poseDe(12))
  }, 30_000)

  it('« online » pendant l’enregistrement fait à la main : le renvoi périmé ne part pas à côté de lui', async () => {
    const { ecrire, serveur } = await ouvrirPuisPanne()
    const repondre = ecrire.getMockImplementation()
    let liberer
    ecrire.mockImplementationOnce(async (...a) => { await new Promise((ok) => { liberer = ok }); return repondre(...a) })
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    await revenirEnLigne()
    await act(async () => { liberer() })
    await screen.findAllByText(/Conception enregistrée/)
    await revenirEnLigne()
    await act(async () => { await new Promise((r) => setTimeout(r, 300)) })
    expect(ecrire).toHaveBeenCalledTimes(2)
    expect(serveur.document).toEqual(poseDe(12))
    expect(screen.queryByTestId('cal-document-modifie')).toBeNull()
  }, 30_000)

  it('« Enregistrer » cliqué pendant le renvoi : retenu, puis envoyé avec le jeton rendu au renvoi', async () => {
    const { ecrire, serveur } = await ouvrirPuisPanne()
    const repondre = ecrire.getMockImplementation()
    let liberer
    ecrire.mockImplementationOnce(async (...a) => { await new Promise((ok) => { liberer = ok }); return repondre(...a) })
    await revenirEnLigne()
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    modifierLaPose(12)
    await userEvent.click(within(screen.getByTestId('cal-enregistrer-calepinage')).getByRole('button'))
    await act(async () => { liberer() })
    await waitFor(() => expect(serveur.ecritures).toBe(2), { timeout: 5000 })
    expect(ecrire.mock.calls.map((c) => c[2])).toEqual([OUVERTURE, OUVERTURE, '1'.repeat(64)])
    expect(serveur.document).toEqual(poseDe(12))
    expect(screen.queryByTestId('cal-document-modifie')).toBeNull()
  }, 30_000)
})

/* Lot 69 — la sortie INTERNE (Retour du navigateur, barre latérale, palette) : montée sur un routeur « data » comme
   l'application (`createBrowserRouter`), le seul que `useBlocker` sait retenir. */
describe('Lot 69 — quitter l’atelier avec un travail non enregistré', () => {
  const ATELIER = `/calepinage/${CTX_CAL.calepinage.id}`
  const AutreGarde = () => { useNavigationGuard(false); return null }
  const monter = async () => {
    const routeur = createMemoryRouter([
      { path: '/liste', element: <p>la liste</p> },
      { path: '/calepinage', element: <p>les calepinages</p> },
      { path: '/calepinage/:id', element: <><ToitureDesign mode="calepinage" /><AutreGarde /></> },
    ], { initialEntries: ['/liste', ATELIER], initialIndex: 1 })
    navigateMock.mockImplementation((...a) => routeur.navigate(...a))
    render(<RouterProvider router={routeur} />)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled(), { timeout: 8000 })
    await screen.findByTestId('cal-retour-liste', {}, { timeout: 8000 })
    return routeur
  }
  const aller = (routeur, ou) => act(async () => { await routeur.navigate(ou); await new Promise((r) => setTimeout(r, 50)) })
  afterEach(() => { navigateMock.mockReset(); confirmMock.mockReset(); confirmMock.mockImplementation(() => Promise.resolve(true)) })

  it('Retour du navigateur : UNE question ; « Rester » garde l’atelier, « Quitter » sort', async () => {
    serveurDuDocument()
    const routeur = await monter()
    await boutonEnregistrer()
    modifierLaPose(9)
    confirmMock.mockResolvedValue(false)
    await aller(routeur, -1)
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Modifications non enregistrées' }))
    expect(routeur.state.location.pathname).toBe(ATELIER)
    confirmMock.mockResolvedValue(true)
    await aller(routeur, -1)
    expect(confirmMock).toHaveBeenCalledTimes(2)
    expect(await screen.findByText('la liste')).toBeInTheDocument()
  }, 30_000)

  it('entre étapes (adresse, Retour, Avance) : aucune question ; un lien interne, si', async () => {
    serveurDuDocument()
    const routeur = await monter()
    await boutonEnregistrer()
    modifierLaPose(9)
    await aller(routeur, `${ATELIER}?onglet=documents`)
    await aller(routeur, -1)
    await aller(routeur, 1)
    expect(routeur.state.location.search).toBe('?onglet=documents')
    expect(confirmMock).not.toHaveBeenCalled()
    confirmMock.mockResolvedValue(false)
    await aller(routeur, '/liste')
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(routeur.state.location.pathname).toBe(ATELIER)
  }, 30_000)

  it('« ‹ Calepinages » : la question du bouton, et elle seule', async () => {
    serveurDuDocument()
    const routeur = await monter()
    await boutonEnregistrer()
    modifierLaPose(9)
    await userEvent.click(screen.getByTestId('cal-retour-liste'))
    await waitFor(() => expect(routeur.state.location.pathname).not.toBe(ATELIER))
    expect(confirmMock).toHaveBeenCalledTimes(1)
    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Quitter sans enregistrer ?' }))
  }, 30_000)

  it('après un enregistrement réussi : sortie libre', async () => {
    const { serveur } = serveurDuDocument()
    const routeur = await monter()
    await boutonEnregistrer()
    modifierLaPose(9)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.ecritures).toBe(1))
    await screen.findAllByText(/Conception enregistrée/)
    await aller(routeur, -1)
    expect(confirmMock).not.toHaveBeenCalled()
    expect(await screen.findByText('la liste')).toBeInTheDocument()
  }, 30_000)

  it('en lecture seule : sortie libre', async () => {
    serveurDuDocument()
    calepinageApi.calepinages.designContext.mockImplementation(async () => ({ data: CTX_RO }))
    const routeur = await monter()
    modifierLaPose(9)
    await aller(routeur, -1)
    expect(confirmMock).not.toHaveBeenCalled()
    expect(await screen.findByText('la liste')).toBeInTheDocument()
  }, 30_000)
})
