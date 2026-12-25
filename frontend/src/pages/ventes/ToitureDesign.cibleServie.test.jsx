import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   La cible SERVIE par design-context, telle que l'atelier la dit — sortis de
   `ToitureDesign.calepinage.test.jsx` (fichier gelé, C20), même harnais :
   1. ACAL1331 — la pose suit la cible servie et son origine (mots compris) ;
   2. Revue ACAL1738 — « renseignez la facture » n'est dit qu'UNE fois.
   3. Lots 56 et 69 — le chemin d'enregistrement de l'atelier (file, jeton, renvoi réseau, sortie).
   PACT13 — les charges utiles viennent des exemples COMMITTÉS du contrat.
   ========================================================================== */

// CALX27 — le bandeau « lecture seule » de l'atelier lit `useHasPermission`
// (store Redux) : ce test rend la page sans Provider, on fige le droit à faux.
vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

import '../../test/toitureDesignHarnessCalepinage'
import { navigateMock, confirmMock } from '../../test/toitureDesignHarnessNavigation'
import { installerHooksCalepinage, initRoofToolPro8, rendreCalepinage, rendreDevis, reinitialiserBoot, brancherBoot, serializeLayout, snapshot, LAYOUT } from '../../test/toitureDesignHarness'
import calepinageApi from '../../api/calepinageApi'
import ventesApi from '../../api/ventesApi'
import { detailAvecUnPan } from '../../test/detailAvecUnPan'
import { toastInfo } from '../../lib/toast'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import ToitureDesign from './ToitureDesign'
import BoutonDevis, { MESSAGE_SYNC_NON_CONFIRMEE } from '../../features/calepinage/BoutonDevis'
import { MESSAGE_ENREGISTREMENT_EXPIRE } from '../../features/calepinage/delaiReseau'
import { ProductionDuDevis } from '../../features/calepinage/atelier/coque/etapes/EtapeResultats'
import { ECRANS_ETAPE, ETAPES } from '../../features/calepinage/atelier/parcoursGuide'

installerHooksCalepinage()

// Amorçage du gros chunk paresseux de l'étape Documents (même motif que ToitureDesign.calepinage.test.jsx) :
// sa première transformation ne compte plus dans l'attente de `cal-generer-devis`.
beforeAll(() => import('../../features/calepinage/atelier/panneauxAtelier'), 240_000)

describe('ToitureDesign — mode calepinage (CAL37)', () => {
  /* ACAL1331 (D-ACAL-76 « dimensionner », 23/11) — un calepinage vierge se pose à la taille de la cible SERVIE : l'atelier
     reçoit le nombre (cible.panneaux) ET son origine, qu'il DIT (« Posé d'après la facture … ») ; sans facture ni devis,
     aucune cible ni origine : la pose d'aujourd'hui (ce qui tient), dite par l'atelier. */
  it('ACAL1331 — décision dimensionner : la pose suit la cible servie et son origine ; sans facture, inchangée', async () => {
    const FACTURES = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_cible_lead')
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context', 'exemple_cible_lead'))
    rendreCalepinage(FACTURES.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const devis = initRoofToolPro8.mock.calls[0][0].hydrate.devis
    expect(FACTURES.cible.source).toBe('factures')
    expect([devis.cible.panneaux, devis.cibleVendue, devis.origineCible]).toEqual([FACTURES.cible.panneaux, false, 'factures'])
    expect(devis.libelleOrigineCible).toBe('Factures du lead') // T4-X8-012 (une cible) — les mots de la carte « Source de la cible »
    expect(devis.libelleApresOrigineCible).toBe('les factures du lead')

    cleanup(); vi.clearAllMocks(); reinitialiserBoot()
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context', 'exemple_sans_devis'))
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context', 'exemple_sans_devis').calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const sans = initRoofToolPro8.mock.calls[0][0].hydrate.devis
    expect([sans.cible.panneaux, sans.origineCible]).toEqual([null, null])
    expect(sans.libelleOrigineCible).toBeNull()
    expect(sans.libelleApresOrigineCible).toBeNull()
  })
})

describe('ToitureDesign — cible estimée vs cible vendue (ACAL195)', () => {
  it('Revue ACAL1738 — « renseignez la facture » dite UNE fois : le bandeau se tait tant que le cadre de taille la dit', async () => {
    // Le 409 du contrat (motif `facture_absente`) : son `refus` EST `cible.refus` du design-context (services/devis.py).
    const QUESTION = exempleContrat('calepinage', 'calepinage_publication', 'exemple_409_confirmation_taille')
    expect(QUESTION.motif).toBe('facture_absente')
    const base = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_cible_refus')
    const ctx = { ...base, cible: { ...base.cible, refus: QUESTION.refus } }
    expect(ctx.calepinage.lead).toBeTruthy()
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: ctx })
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, version: null } })
    calepinageApi.calepinages.genererDevis.mockRejectedValue({ response: { status: 409, data: QUESTION } })
    calepinageApi.calepinages.get.mockResolvedValue(detailAvecUnPan())

    rendreCalepinage(ctx.calepinage.id, '?onglet=documents')
    expect(await screen.findByTestId('acal-cible-estimee', {}, { timeout: 15_000 })).toHaveTextContent(QUESTION.refus)
    await screen.findByTestId('cal-generer-devis', {}, { timeout: 15_000 })
    await waitFor(() => expect(screen.getByTestId('cal-generer-devis')).toBeEnabled())
    await userEvent.click(screen.getByTestId('cal-generer-devis'))

    expect(await screen.findByTestId('cal-devis-confirmation-taille', {}, { timeout: 10_000 }))
      .toHaveTextContent(QUESTION.detail)
    await waitFor(() => expect(screen.queryByTestId('acal-cible-estimee')).toBeNull())
    expect(screen.getAllByText(/renseignez la facture/i)).toHaveLength(1)
  })
})

describe('ToitureDesign — calepinage sans aucun panneau', () => {
  it('les deux boutons « Générer le devis » inactifs dès l’ouverture, avec la raison et le geste, rien envoyé', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))
    calepinageApi.calepinages.genererDevis.mockClear()
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id, '?onglet=documents')
    expect(await screen.findByTestId('cal-devis-refus-connu', {}, { timeout: 15_000 })).toHaveTextContent('posez des panneaux')
    expect(await screen.findByTestId('cal-devis-refus-connu-haut', {}, { timeout: 15_000 })).toHaveTextContent('posez des panneaux')
    expect(screen.getByTestId('cal-generer-devis')).toBeDisabled()
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeDisabled()
    await userEvent.click(screen.getByTestId('cal-generer-devis'))
    expect(calepinageApi.calepinages.genererDevis).not.toHaveBeenCalled()
  }, 60_000)
})

describe('ACAL1285 / ACAL1300 — le cadre du panneau d’étape, étape par étape', () => {
  it('ACAL1285 — chaque étape guidée rend son titre d’ECRANS_ETAPE sous « Étape N sur 5 », pied = ETAPES[i].action ; Électrique : « Étape 3 sur 5 · Le raccordement » + « Voir les résultats »', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id)
    await screen.findByTestId('cal-coque')
    const etapesAPanneau = ['toit', 'panneaux', 'electrique']
    for (const cle of etapesAPanneau) {
      const i = ETAPES.findIndex((e) => e.cle === cle)
      await userEvent.click(screen.getByTestId(`cal-etape-${cle}`))
      const panneau = await screen.findByTestId('cal-panneau-etape')
      await waitFor(() => expect(screen.getByTestId('cal-panneau-etape-titre')).toHaveTextContent(ECRANS_ETAPE[cle].titre))
      expect(within(panneau).getByText(`Étape ${i + 1} sur 5`)).toBeTruthy()
      expect(ECRANS_ETAPE[cle].titre).toBeTruthy()
      expect(await screen.findByTestId('cal-action-etape-suivante')).toHaveTextContent(ETAPES[i].action)
    }
    // ACAL1300 — l'étape 3 : « Étape 3 sur 5 », « Le raccordement », pied « Voir les résultats ».
    expect(screen.getByTestId('cal-panneau-etape-titre')).toHaveTextContent('Le raccordement')
    expect(screen.getByText('Étape 3 sur 5')).toBeTruthy()
    expect(screen.getByTestId('cal-action-etape-suivante')).toHaveTextContent('Voir les résultats')
    // Résultats et Documents (D-ACAL-190) : « Étape N sur 5 » et le titre dits aux lecteurs d'écran seulement.
    for (const [cle, n] of [['resultats', 4], ['documents', 5]]) {
      await userEvent.click(screen.getByTestId(`cal-etape-${cle}`))
      await waitFor(() => expect(screen.getByTestId('cal-plein-etape-tete')).toHaveTextContent(`Étape ${n} sur 5`))
      expect(screen.getByTestId('cal-plein-etape-tete')).toHaveTextContent(ECRANS_ETAPE[cle].titre)
    }
  }, 60_000)
})

describe('ACAL1298 — l’étape Panneaux guidée rend l’écran des panneaux, dans l’ordre', () => {
  it('ACAL1298 — le panneau d’étape porte la carte Panneau, « Combien de panneaux ? », « Sens de pose », dans cet ordre', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id)
    await screen.findByTestId('cal-coque')
    await userEvent.click(screen.getByTestId('cal-etape-panneaux'))
    const panneau = await screen.findByTestId('cal-panneau-etape')
    const carte = await within(panneau).findByTestId('cal-panneaux-module', {}, { timeout: 15_000 })
    const combien = await within(panneau).findByRole('heading', { name: 'Combien de panneaux ?' })
    const sens = within(panneau).getByRole('heading', { name: 'Sens de pose' })
    const apres = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(apres(carte, combien)).toBe(true)
    expect(apres(combien, sens)).toBe(true)
  }, 60_000)
})

describe('ACAL1285 — le pied des étapes 4 et 5 dans la coque', () => {
  it('ACAL1285 — Résultats : le bouton or « Préparer les documents » est au pied ; Documents : aucun bouton de pied, « Générer le devis » à la place', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id)
    await screen.findByTestId('cal-coque')
    const resultats = ETAPES.find((e) => e.cle === 'resultats')
    await userEvent.click(screen.getByTestId('cal-etape-resultats'))
    const pied = await screen.findByTestId('cal-resultats-pied', {}, { timeout: 15_000 })
    expect(within(pied).getByRole('button', { name: new RegExp(resultats.action) })).toBeTruthy()
    expect(resultats.action).toBe('Préparer les documents')
    await userEvent.click(screen.getByTestId('cal-etape-documents'))
    await screen.findByTestId('cal-generer-devis', {}, { timeout: 15_000 })
    expect(screen.queryByTestId('cal-action-etape-suivante')).toBeNull()
  }, 60_000)
})

describe('ACAL1727 — le bouton de pied de Résultats ouvre l’étape suivante', () => {
  it('ACAL1727 — un clic sur « Préparer les documents » ouvre Documents : « Étape 5 sur 5 », « Les documents », et l’étape active du rail change', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id)
    await screen.findByTestId('cal-coque')
    await userEvent.click(screen.getByTestId('cal-etape-resultats'))
    await waitFor(() => expect(screen.getByTestId('cal-plein-etape-tete')).toHaveTextContent('Étape 4 sur 5'))
    const pied = await screen.findByTestId('cal-resultats-pied', {}, { timeout: 15_000 })
    await userEvent.click(within(pied).getByRole('button', { name: /Préparer les documents/ }))
    await waitFor(() => expect(screen.getByTestId('cal-plein-etape-tete')).toHaveTextContent('Étape 5 sur 5'))
    expect(screen.getByTestId('cal-plein-etape-tete')).toHaveTextContent(ECRANS_ETAPE.documents.titre)
    expect(screen.getByTestId('cal-etape-documents')).toHaveAttribute('aria-current', 'step')
  }, 60_000)
})

describe('ACAL1816 — le profil d’horizon enregistré sur une scène propre est un enregistrement', () => {
  const clef = 'calepinage.mode_expert.anonyme'
  const clesBrouillon = () => Object.keys(window.localStorage).filter((k) => /brouillon/i.test(k))
  afterEach(() => {
    vi.useRealTimers()
    try {
      window.localStorage.removeItem(clef)
      clesBrouillon().forEach((k) => window.localStorage.removeItem(k))
    } catch { /* ignoré */ }
  })
  // Seules les minuteries À INTERVALLE sont simulées (sondage de la scène 1,5 s, sondage de repli du brouillon 4 s) :
  // elles avancent d'elles-mêmes, et `avancer(10 s)` joue plus de deux tics stables sans attendre 10 s réelles.
  const avancer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

  /* Page montée sur une scène propre, onglet Horizon, profil enregistré par le vrai bouton. Rend `modifierScene`, qui
     fait changer la scène sérialisée comme le ferait un vrai geste sur le toit. */
  const enregistrerProfilSurScenePropre = async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'], shouldAdvanceTime: true })
    window.localStorage.setItem(clef, '1')
    const CTX = exempleContrat('calepinage', 'calepinage_design_context')
    calepinageApi.calepinages.designContext.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_design_context'))
    // Détail servi : aucune version ni saisie électrique (ACAL2177) enregistrée, aucun panneau (la scène chargée n'en pose pas) — l'heure « Enregistré à »
    // ne peut donc venir que de l'enregistrement de la section.
    const detail = exempleContrat('calepinage', 'calepinage_detail')
    calepinageApi.calepinages.get.mockResolvedValue({
      data: { ...detail, layout_nb_panneaux: 0, versions: { ...detail.versions, derniere_le: null }, saisie_electrique_le: null } })
    const points = [0, 45, 90, 135, 180, 225, 270, 315].map((azimuthDeg) => ({ azimuthDeg, heightDeg: 5 }))
    // Le document servi EST la scène chargée : la scène est propre au départ.
    const servi = { ...LAYOUT, horizonProfile: { source: 'saisie', points } }
    calepinageApi.calepinages.layout.mockResolvedValue({
      data: { roof_layout: servi, empreinte_document: 'E0' } })
    calepinageApi.calepinages.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    // Le constructeur applique la section : la scène sérialisée CHANGE (comme le vrai).
    let appliquee = false
    let modifiee = false
    serializeLayout.mockImplementation(() => {
      const scene = appliquee ? { ...servi, zones: [{ id: 'z1' }, { id: 'z2' }] } : servi
      return modifiee ? { ...scene, zones: [...scene.zones, { id: 'z3' }] } : scene
    })
    brancherBoot({ appliquerSection: () => { appliquee = true } })

    rendreCalepinage(CTX.calepinage.id, '?onglet=horizon')
    const bouton = await screen.findByRole('button', { name: 'Enregistrer le profil' }, { timeout: 15_000 })
    await waitFor(() => expect(bouton).toBeEnabled())
    await waitFor(() => expect(screen.getByRole('button', { name: /Enregistrer le calepinage/ })).toBeEnabled())
    expect(screen.queryByText(/Enregistré à \d{2}:\d{2}/)).toBeNull()
    // Un geste de l'utilisateur fige la référence de scène (ACAL1661) ; la scène est alors propre.
    fireEvent.pointerDown(document.body)
    await userEvent.click(bouton)

    expect(await screen.findByText(/Profil d’horizon enregistré/)).toBeTruthy()
    expect(appliquee).toBe(true)
    expect(await screen.findByText(/Enregistré à \d{2}:\d{2}/)).toBeTruthy()
    return { modifierScene: () => { modifiee = true } }
  }

  it('ACAL1816 — après « Enregistrer le profil » : « Enregistré à hh:mm », aucune modification en suspens, aucun brouillon', async () => {
    await enregistrerProfilSurScenePropre()
    // Le sondage de la scène (1,5 s) ne la voit pas modifiée ; la minuterie de brouillon n'écrit rien.
    await act(async () => { await new Promise((r) => setTimeout(r, 2000)) })
    expect(screen.queryByText(/Modifications non enregistrées/)).toBeNull()
    expect(screen.getByText(/Enregistré à \d{2}:\d{2}/)).toBeTruthy()
    expect(clesBrouillon()).toEqual([])
    // 10 s sans geste : plus de deux tics du sondage de repli (4 s). Rien n'est écrit, rien n'est envoyé.
    await avancer(10_000)
    expect(clesBrouillon()).toEqual([])
    expect(calepinageApi.calepinages.envoyerBrouillon).not.toHaveBeenCalled()
    expect(screen.queryByText(/Modifications non enregistrées/)).toBeNull()
  }, 60_000)

  it('ACAL1816 — un VRAI geste après « Enregistrer le profil » écrit bien un brouillon (la fonction vit)', async () => {
    const { modifierScene } = await enregistrerProfilSurScenePropre()
    await avancer(10_000)
    expect(clesBrouillon()).toEqual([])
    modifierScene()
    fireEvent.pointerDown(document.body)
    await avancer(10_000)
    // Rangé sous l'empreinte SERVIE après l'enregistrement du profil (E1) : c'est elle qu'un rechargement relit.
    expect(clesBrouillon().filter((k) => k.startsWith('calepinage_brouillon:'))).toEqual([expect.stringMatching(/:E1$/)])
    expect(calepinageApi.calepinages.envoyerBrouillon).toHaveBeenCalled()
  }, 60_000)

  it('ACAL400 — le serveur refuse le brouillon (400, pan de plus de 10 hectares) : la phrase reste affichée, elle n’est pas avalée', async () => {
    const phrase = 'Le pan « Zone 3 » n’est pas enregistré : son tracé dépasse 10 hectares. Zoomez sur le toit, effacez ce pan et retracez-le.'
    calepinageApi.calepinages.envoyerBrouillon.mockRejectedValue({ response: { status: 400, data: { 'layout.zones.2.vertices': phrase } } })
    const { modifierScene } = await enregistrerProfilSurScenePropre()
    modifierScene()
    fireEvent.pointerDown(document.body)
    await avancer(10_000)
    expect(calepinageApi.calepinages.envoyerBrouillon).toHaveBeenCalled()
    const alerte = await screen.findByTestId('cal-erreur-enregistrement')
    expect(alerte).toHaveTextContent('son tracé dépasse 10 hectares')
  }, 60_000)

  it('ACAL400 — le refus du brouillon ne survit pas au miroir qui l’a dit : un enregistrement réussi (empreinte changée) le retire de la barre', async () => {
    const phrase = 'Le pan « Zone 3 » n’est pas enregistré : son tracé dépasse 10 hectares. Zoomez sur le toit, effacez ce pan et retracez-le.'
    calepinageApi.calepinages.envoyerBrouillon.mockRejectedValue({ response: { status: 400, data: { 'layout.zones.2.vertices': phrase } } })
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue({ data: { empreinte_document: 'F'.repeat(64) } })
    const { modifierScene } = await enregistrerProfilSurScenePropre()
    modifierScene()
    fireEvent.pointerDown(document.body)
    await avancer(10_000)
    expect(await screen.findByTestId('cal-erreur-enregistrement')).toHaveTextContent('son tracé dépasse 10 hectares')
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(screen.queryByText(/son tracé dépasse 10 hectares/)).toBeNull())
  }, 60_000)
})

describe('ToitureDesign — délai dépassé à l’enregistrement (ACAL1905)', () => {
  it('ACAL1905 — l’écriture expirée mais faite : une seule écriture, « Enregistré », et le prochain « Enregistrer » porte la NOUVELLE empreinte', async () => {
    const ecrire = calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel
    const nouvelle = 'c'.repeat(64)
    // Le serveur, une fois l'écriture faite, sert la nouvelle empreinte dans le design-context relu (jeton de la suite).
    const relu = reponseContrat('calepinage', 'calepinage_design_context')
    relu.data = { ...relu.data, geometrie: { ...relu.data.geometrie, empreinte_document: nouvelle } }
    calepinageApi.calepinages.designContext
      .mockResolvedValueOnce(reponseContrat('calepinage', 'calepinage_design_context')).mockResolvedValue(relu)
    ecrire.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })
    ecrire.mockResolvedValue({ data: { empreinte_document: 'd'.repeat(64) } })
    serializeLayout.mockReturnValue(LAYOUT)
    calepinageApi.calepinages.layout.mockResolvedValue({ data: { empreinte_document: nouvelle, roof_layout: LAYOUT } })
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))

    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id)
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await screen.findByText(/Enregistré à \d{2}:\d{2}/)
    // L'écriture expirée n'est pas rejouée : le serveur l'a faite, rien n'est écrit deux fois.
    expect(ecrire).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('cal-erreur-enregistrement')).toBeNull()

    // Une retouche de la conception rouvre « Enregistrer » (un geste, puis une scène modifiée).
    fireEvent.pointerDown(document.body)
    serializeLayout.mockReturnValue({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: 9 }] })
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }, { timeout: 6000 }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    expect(ecrire.mock.calls[1][2]).toBe(nouvelle) // le jeton If-Match : l'empreinte relue, pas celle d'avant
  }, 30_000)
})

/* Lot 56 (rejeu 24) — « Enregistrer » cliqué PENDANT un enregistrement en vol (pose changée entre-temps) était perdu sans
   message : le bouton était désactivé pendant l'écriture, l'en-tête restait « Modifications non enregistrées », le serveur
   gardait l'ancienne pose. Le clic est RETENU (un seul en attente) et REJOUÉ avec la DERNIÈRE pose dès que le premier
   aboutit ; l'en-tête dit « Enregistrement… » jusqu'à la fin du dernier. Même bouton au téléphone (BarreEnregistrement,
   seule consommatrice de `onEnregistrer`) ; l'atelier n'a pas de Ctrl+S. */
describe('Lot 56 — un « Enregistrer » cliqué pendant un enregistrement en vol est retenu puis rejoué', () => {
  const pose = (n) => ({ ...LAYOUT, zones: [{ id: 'z1', neededAuto: false, neededPanels: n }] })
  const relue = 'b'.repeat(64)
  const preparer = () => {
    const ecrire = calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel
    const lent = {}
    ecrire.mockImplementationOnce(() => new Promise((resolve, reject) => { lent.finir = resolve; lent.echouer = reject }))
    // Le serveur sert, après la première écriture, l'empreinte nouvelle : le rejeu doit la porter (If-Match à jour).
    const ctx = reponseContrat('calepinage', 'calepinage_design_context')
    ctx.data = { ...ctx.data, geometrie: { ...ctx.data.geometrie, empreinte_document: relue } }
    calepinageApi.calepinages.designContext
      .mockResolvedValueOnce(reponseContrat('calepinage', 'calepinage_design_context')).mockResolvedValue(ctx)
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide'))
    serializeLayout.mockReturnValue(pose(8))
    rendreCalepinage(exempleContrat('calepinage', 'calepinage_design_context').calepinage.id)
    const bouton = () => within(screen.getByTestId('cal-enregistrer-calepinage')).getByRole('button')
    const enTete = () => screen.getByTestId('cal-etat-enregistrement')
    // Clic pendant le vol, après un VRAI changement de pose (un geste, puis une scène sérialisée autre).
    const cliquerApresPose = async (n) => {
      fireEvent.pointerDown(document.body)
      serializeLayout.mockReturnValue(pose(n))
      await userEvent.click(bouton())
    }
    return { ecrire, lent, bouton, enTete, cliquerApresPose }
  }

  it('Lot 56 — trois clics pendant le vol : DEUX écritures, la seconde après la première avec la DERNIÈRE pose et l’empreinte relue ; « Enregistrement… » tout le vol, puis « Enregistré à »', async () => {
    const { ecrire, lent, enTete, cliquerApresPose } = preparer()
    // Les deux réponses tombent dans la MÊME seconde (en-tête HTTP `Date`, résolution d'une seconde) : le rejeu doit
    // quand même faire relire le document servi (compte de panneaux, heure), sinon la barre compare la scène au compte
    // relu après le PREMIER et reste « Modifications non enregistrées » (banc CI du lot 56, 4 passes sur 5).
    const date = 'Sun, 20 Dec 2026 06:30:00 GMT'
    const version = (n) => { const j = new Date(); j.setUTCHours(9, n, 0, 0); return n ? j.toISOString() : null } // 0 : rien d'écrit ; heure du Maroc (UTC), jamais celle du poste
    const detail = reponseContrat('calepinage', 'calepinage_detail', 'exemple_vide')
    calepinageApi.calepinages.get.mockImplementation(() => Promise.resolve({ ...detail,
      data: { ...detail.data, versions: { ...detail.data.versions, derniere_le: version(abouties) } } }))
    let abouties = 0 // écritures dont la réponse est rendue : la version servie les suit
    const rejeu = {}
    ecrire.mockImplementationOnce(() => new Promise((resolve) => { rejeu.finir = resolve }))
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(1))
    expect(enTete()).toHaveTextContent('Enregistrement…')
    await cliquerApresPose(12)
    await cliquerApresPose(14)
    expect(ecrire).toHaveBeenCalledTimes(1) // rien ne part tant que le premier vole
    expect(enTete()).toHaveTextContent('Enregistrement…')
    expect(screen.getByText(/vos dernières modifications seront enregistrées juste après/)).toBeTruthy()

    abouties = 1
    await act(async () => { lent.finir({ data: { empreinte_document: relue }, headers: { date } }) }) // le serveur rend l'empreinte qu'il sert ensuite
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(enTete()).toHaveTextContent('Enregistrement…'))
    abouties = 2
    await act(async () => { rejeu.finir({ data: { empreinte_document: 'e'.repeat(64) }, headers: { date } }) })
    expect(ecrire.mock.calls[0][1].zones[0].neededPanels).toBe(8)
    expect(ecrire.mock.calls[1][1].zones[0].neededPanels).toBe(14) // la DERNIÈRE pose, pas celle du deuxième clic
    expect(ecrire.mock.calls[1][2]).toBe(relue) // le jeton If-Match du rejeu : l'empreinte rendue par le premier
    await waitFor(() => expect(enTete()).toHaveTextContent('Enregistré à 09:02'), { timeout: 6000 }) // relu APRÈS le rejeu
    expect(ecrire).toHaveBeenCalledTimes(2) // un seul en attente, jamais deux
    expect(screen.queryByTestId('cal-erreur-enregistrement')).toBeNull()
  }, 30_000)

  it('Lot 56 — le rejeu en échec est dit en clair (jamais un numéro d’erreur) et la pose reste « non enregistrée »', async () => {
    const { ecrire, lent, enTete, cliquerApresPose } = preparer()
    ecrire.mockRejectedValue({ response: { status: 500, data: {} } })
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(1))
    await cliquerApresPose(12)
    await act(async () => { lent.finir({ data: { empreinte_document: 'd'.repeat(64) } }) })
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    const erreur = await screen.findByTestId('cal-erreur-enregistrement')
    expect(erreur).toHaveTextContent('Le serveur ne répond pas pour le moment : réessayez dans un instant.')
    expect(erreur.textContent).not.toMatch(/\d{3}/)
    await waitFor(() => expect(enTete()).toHaveTextContent('Modifications non enregistrées'), { timeout: 6000 })
  }, 30_000)

  it('Lot 56 — le premier en échec est dit en clair ; le clic retenu n’est pas rejoué sur un refus', async () => {
    const { ecrire, lent, enTete, cliquerApresPose } = preparer()
    await userEvent.click(await screen.findByRole('button', { name: /Enregistrer le calepinage/ }))
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(1))
    await cliquerApresPose(12)
    await act(async () => { lent.echouer({ response: { status: 400, data: { roof_layout: 'Le toit tracé est invalide.' } } }) })
    expect(await screen.findByTestId('cal-erreur-enregistrement')).toHaveTextContent('Le toit tracé est invalide.')
    await waitFor(() => expect(enTete()).toHaveTextContent('Modifications non enregistrées'), { timeout: 6000 })
    expect(ecrire).toHaveBeenCalledTimes(1)
  }, 30_000)
})

/* Lot 69 (cloud 5) — le chemin d'enregistrement de l'atelier. Le serveur simulé applique LA règle du vrai : une écriture
   complète dont le jeton n'est plus celui du document rangé est refusée (409 `document_modifie`), rien n'est écrit. */
const CTX_CAL = exempleContrat('calepinage', 'calepinage_design_context')
const CTX_RO = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_accepte')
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
  calepinageApi.calepinages.layout.mockImplementation(async () => ({ data: { roof_layout: serveur.document, empreinte_document: serveur.jeton } }))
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

describe('Lot 69 — quitter pendant la capture de la vue 3D', () => {
  it('écriture réussie, capture encore en attente : le brouillon est déjà effacé, et quitter n’en laisse aucun', async () => {
    const cles = () => Object.keys(window.localStorage).filter((k) => k.startsWith('calepinage_brouillon:'))
    cles().forEach((k) => window.localStorage.removeItem(k)) // restes des cas précédents
    try {
      const { serveur } = serveurDuDocument()
      snapshot.mockReturnValue(new Promise(() => {}))
      const { unmount } = rendreCalepinage(CTX_CAL.calepinage.id)
      await boutonEnregistrer()
      modifierLaPose(9)
      act(() => { window.dispatchEvent(new Event('pagehide')) }) // le brouillon du travail en cours est écrit
      expect(cles()).not.toEqual([])
      await userEvent.click(await boutonEnregistrer())
      await screen.findByText('Capture de la vue 3D…')
      expect(serveur.ecritures).toBe(1)
      expect(cles()).toEqual([])
      await waitFor(() => expect(calepinageApi.calepinages.effacerBrouillon).toHaveBeenCalled())
      calepinageApi.calepinages.envoyerBrouillon.mockClear()
      unmount()
      expect(cles()).toEqual([])
      expect(calepinageApi.calepinages.envoyerBrouillon).not.toHaveBeenCalled()
    } finally {
      cles().forEach((k) => window.localStorage.removeItem(k))
    }
  }, 30_000)
  // Fermer l'onglet arrête tout : le devis lié est mis à jour APRÈS la capture (il en reprend l'image).
  it('atelier du devis : fermer l’onglet est retenu jusqu’à la mise à jour du devis lié, puis libre', async () => {
    const retenu = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    const { serveur } = serveurDuDocument()
    calepinageApi.calepinages.depuisModele.mockResolvedValue({ data: { id: CTX_CAL.calepinage.id } })
    let finirCapture
    let finirDevis
    snapshot.mockReturnValue(new Promise((ok) => { finirCapture = ok }))
    calepinageApi.calepinages.syncDevis.mockReturnValue(new Promise((ok) => { finirDevis = ok }))
    rendreDevis(CTX_CAL.calepinage.devis_lie.id)
    const bouton = await screen.findByRole('button', { name: /Enregistrer la conception/ }, { timeout: 8000 })
    expect(retenu()).toBe(false)
    modifierLaPose(9)
    await userEvent.click(bouton)
    await screen.findByText('Capture de la vue 3D…')
    expect(serveur.ecritures).toBe(1)
    expect(retenu()).toBe(true)
    await act(async () => { finirCapture(null) })
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    expect(retenu()).toBe(true)
    await act(async () => { finirDevis({ data: { inchange: false, avertissements: [] } }) })
    await waitFor(() => expect(retenu()).toBe(false))
  }, 30_000)
  it('quitter alors que l’envoi est en vol : sa réussite efface le brouillon laissé au démontage', async () => {
    const cles = () => Object.keys(window.localStorage).filter((k) => /^calepinage_brouillon(_garde)?:/.test(k))
    cles().forEach((k) => window.localStorage.removeItem(k))
    try {
      const { ecrire, serveur } = serveurDuDocument()
      let liberer
      const repondre = ecrire.getMockImplementation()
      ecrire.mockImplementationOnce(async (...a) => { await new Promise((ok) => { liberer = ok }); return repondre(...a) })
      const { unmount } = rendreCalepinage(CTX_CAL.calepinage.id)
      await boutonEnregistrer()
      modifierLaPose(9)
      await new Promise((ok) => setTimeout(ok, 0)) // le gestionnaire retient le geste
      await userEvent.click(await boutonEnregistrer())
      await waitFor(() => expect(liberer).toBeTruthy())
      unmount()
      expect(cles()).not.toEqual([]) // rien n'est encore enregistré : le travail est gardé
      calepinageApi.calepinages.effacerBrouillon.mockClear()
      await act(async () => { liberer() })
      await waitFor(() => expect(cles()).toEqual([]))
      expect(serveur.ecritures).toBe(1)
      await waitFor(() => expect(calepinageApi.calepinages.effacerBrouillon).toHaveBeenCalled())
    } finally {
      cles().forEach((k) => window.localStorage.removeItem(k))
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

  // Un envoi dont le test décide la fin ; `echouer` = coupure du réseau.
  const envoiEnVol = (ecrire) => {
    const vol = {}
    ecrire.mockImplementationOnce(() => new Promise((_, ko) => { vol.echouer = () => act(async () => { ko(PANNE_RESEAU) }) }))
    return vol
  }

  it('« online » pendant un second envoi, qui échoue : le renvoi promis part dès que la file se libère, une fois', async () => {
    const { ecrire, serveur } = await ouvrirPuisPanne()
    const vol = envoiEnVol(ecrire)
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(2))
    await revenirEnLigne()
    expect(ecrire).toHaveBeenCalledTimes(2)
    await vol.echouer()
    await screen.findAllByText(/enregistrée au retour du réseau/)
    expect(ecrire).toHaveBeenCalledTimes(3)
    expect(serveur.document).toEqual(poseDe(12))
  }, 30_000)

  it('« online » pendant le PREMIER envoi, qui échoue : le renvoi part aussi', async () => {
    const { ecrire, serveur } = serveurDuDocument()
    const vol = envoiEnVol(ecrire)
    rendreCalepinage(CTX_CAL.calepinage.id)
    await boutonEnregistrer()
    modifierLaPose(9)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(vol.echouer).toBeTruthy())
    await revenirEnLigne()
    await vol.echouer()
    await waitFor(() => expect(serveur.document).toEqual(poseDe(9)))
    expect(ecrire).toHaveBeenCalledTimes(2)
  }, 30_000)

  it('le renvoi échoue lui aussi : il attend le prochain retour du réseau, sans repartir seul', async () => {
    const { ecrire, serveur } = await ouvrirPuisPanne()
    ecrire.mockRejectedValueOnce(PANNE_RESEAU)
    await revenirEnLigne()
    await act(async () => { await new Promise((r) => setTimeout(r, 300)) })
    expect(ecrire).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/envoi automatique au retour du réseau/)).toBeInTheDocument()
    await revenirEnLigne()
    await waitFor(() => expect(serveur.document).toEqual(poseDe(9)))
    expect(ecrire).toHaveBeenCalledTimes(3)
  }, 30_000)

  // Relecture 3 — le serveur ÉCRIT, puis la réponse se perd ; `illisible` : la relecture immédiate échoue aussi (réseau coupé).
  const ouvrirPuisReponsePerdue = async ({ illisible = true } = {}) => {
    const { ecrire, serveur } = serveurDuDocument()
    const regle = ecrire.getMockImplementation()
    ecrire.mockImplementationOnce(async (...a) => {
      await regle(...a)
      if (illisible) calepinageApi.calepinages.layout.mockRejectedValueOnce(PANNE_RESEAU)
      throw PANNE_RESEAU
    })
    rendreCalepinage(CTX_CAL.calepinage.id)
    await boutonEnregistrer()
    modifierLaPose(9)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.ecritures).toBe(1))
    return { ecrire, serveur, regle }
  }
  const ATTENTE = /envoi automatique au retour du réseau/

  it('réponse perdue, le serveur relu porte CE document : l’écriture est tenue pour réussie, sans renvoi', async () => {
    const { ecrire, serveur } = await ouvrirPuisReponsePerdue({ illisible: false })
    await screen.findAllByText(/Conception enregistrée/)
    expect(screen.queryByText(ATTENTE)).toBeNull()
    await revenirEnLigne()
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.document).toEqual(poseDe(12)))
    expect(ecrire.mock.calls.map((c) => c[2])).toEqual([OUVERTURE, '1'.repeat(64)])
  }, 30_000)

  it('réponse perdue, puis renvoi : son 409 vient de NOTRE écriture, il est tenu pour réussi et la suite s’enregistre', async () => {
    const { ecrire, serveur } = await ouvrirPuisReponsePerdue()
    await screen.findByText(ATTENTE)
    await revenirEnLigne()
    await screen.findAllByText(/enregistrée au retour du réseau/)
    expect(screen.queryByTestId('cal-document-modifie')).toBeNull()
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.document).toEqual(poseDe(12)))
    expect(ecrire.mock.calls.map((c) => c[2])).toEqual([OUVERTURE, OUVERTURE, '1'.repeat(64)])
  }, 30_000)

  it('réponse perdue, puis une AUTRE pose enregistrée à la main : elle s’écrit par-dessus la nôtre', async () => {
    const { serveur } = await ouvrirPuisReponsePerdue()
    await screen.findByText(ATTENTE)
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(serveur.document).toEqual(poseDe(12)))
    await screen.findAllByText(/Conception enregistrée/)
    expect(screen.queryByTestId('cal-document-modifie')).toBeNull()
  }, 30_000)

  it('réponse perdue, puis un COLLÈGUE enregistre : renvoi et enregistrement refusés, son travail reste', async () => {
    const { ecrire, serveur } = await ouvrirPuisReponsePerdue()
    await screen.findByText(ATTENTE)
    Object.assign(serveur, { jeton: DU_COLLEGUE, document: poseDe(20) })
    await revenirEnLigne()
    expect(await screen.findByTestId('cal-document-modifie')).toHaveTextContent(DETAIL_MODIFIE)
    modifierLaPose(12)
    await userEvent.click(await boutonEnregistrer())
    await waitFor(() => expect(ecrire).toHaveBeenCalledTimes(3))
    expect(await screen.findByTestId('cal-document-modifie')).toBeInTheDocument()
    expect(ecrire.mock.calls.map((c) => c[2])).toEqual([OUVERTURE, OUVERTURE, OUVERTURE])
    expect(serveur.document).toEqual(poseDe(20))
  }, 30_000)
})

/* Lot 69 — la sortie INTERNE (Retour du navigateur, barre latérale, palette) : montée sur un routeur « data » comme
   l'application (`createBrowserRouter`), le seul que `useBlocker` sait retenir. */
describe('Lot 69 — quitter l’atelier avec un travail non enregistré', () => {
  const ATELIER = `/calepinage/${CTX_CAL.calepinage.id}`
  const AutreGarde = () => { useNavigationGuard(false); return null }
  const monter = async (voisin = null) => {
    const routeur = createMemoryRouter([
      { path: '/ventes/devis/:id/design', element: <p>la version 2</p> },
      { path: '/liste', element: <p>la liste</p> },
      { path: '/calepinage', element: <p>les calepinages</p> },
      { path: '/calepinage/:id', element: <><ToitureDesign mode="calepinage" /><AutreGarde />{voisin}</> },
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

  // La phrase de la question (bouton : texte ; navigation : élément lu à l'ouverture de la boîte).
  const lue = () => {
    const { description } = confirmMock.mock.calls.at(-1)[0]
    if (typeof description === 'string') return description
    return render(<p>{description}</p>).container.textContent
  }
  const GARDE = /seront gardées en brouillon sur \S+ \S+ et reproposées à la prochaine ouverture/
  const cles = () => Object.keys(window.localStorage).filter((k) => /^calepinage_brouillon(_garde)?:/.test(k))

  it('les trois questions (lien, « ‹ Calepinages », « Recharger ») disent que le travail est gardé en brouillon, et il l’est', async () => {
    cles().forEach((k) => window.localStorage.removeItem(k))
    try {
      const { serveur } = serveurDuDocument()
      const routeur = await monter()
      await boutonEnregistrer()
      modifierLaPose(9)
      confirmMock.mockResolvedValue(false)
      await aller(routeur, '/liste')
      expect(lue()).toMatch(GARDE)
      expect(cles()).not.toEqual([])
      await userEvent.click(screen.getByTestId('cal-retour-liste'))
      expect(lue()).toMatch(GARDE)
      expect(lue()).toContain('Fermer quand même ?')
      serveur.jeton = DU_COLLEGUE
      await userEvent.click(await boutonEnregistrer())
      await userEvent.click(await screen.findByRole('button', { name: /^Recharger/ }))
      expect(lue()).toMatch(GARDE)
      expect(lue()).not.toContain('perdues')
    } finally {
      cles().forEach((k) => window.localStorage.removeItem(k))
    }
  }, 30_000)

  it('stockage refusé : aucun brouillon promis', async () => {
    cles().forEach((k) => window.localStorage.removeItem(k))
    const ecrireVraiment = Storage.prototype.setItem
    const refus = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function ecrire(cle, valeur) {
      if (cle.startsWith('calepinage_brouillon')) throw new Error('QuotaExceededError')
      return ecrireVraiment.call(this, cle, valeur)
    })
    try {
      serveurDuDocument()
      const routeur = await monter()
      await boutonEnregistrer()
      modifierLaPose(9)
      confirmMock.mockResolvedValue(false)
      await aller(routeur, '/liste')
      expect(lue()).toContain('pourraient être perdues')
      expect(lue()).not.toContain('gardées')
    } finally {
      refus.mockRestore()
    }
  }, 30_000)
  // Les trois « Réviser » de l'atelier : chacun crée la version 2 PUIS navigue vers elle.
  const DETAIL_CAL = exempleContrat('calepinage', 'calepinage_detail')
  const PRODUCTION = { devis: 41, reference: 'DEV-41', statut: 'envoye', production_annuelle_kwh: 12600 }
  const LIE_FRANCHI = { ...CTX_RO.calepinage.devis_lie, conception_franchissable: true }
  describe.each([
    ['le bandeau du devis figé', 'acal-reviser-lecture-seule', null, { ...CTX_RO, calepinage: { ...CTX_RO.calepinage, devis_lie: LIE_FRANCHI } }],
    ['l’étape Résultats', 'cal-reviser-devis-ecart', <ProductionDuDevis key="r" bloc={PRODUCTION} p50={13000} />, null],
    ['l’étape Documents', 'cal-devis-reviser-lecture-seule',
      <BoutonDevis key="d" calepinageId={DETAIL_CAL.id} detail={DETAIL_CAL} lectureSeule revisionPossible />, null],
  ])('« Réviser » depuis %s', (_ou, bouton, voisin, ctx) => {
    const ouvrir = async () => {
      serveurDuDocument()
      if (ctx) calepinageApi.calepinages.designContext.mockImplementation(async () => ({ data: ctx }))
      vi.spyOn(window, 'confirm').mockReturnValue(true) // « Réviser le devis accepté ? »
      ventesApi.reviserDevis.mockReset()
      ventesApi.reviserDevis.mockResolvedValue({ data: { id: 913, reference: 'DEV-V2', version: 2 } })
      const routeur = await monter(voisin)
      await screen.findByTestId(bouton, {}, { timeout: 15_000 })
      await new Promise((ok) => setTimeout(ok, 1600)) // la scène de référence est relevée
      modifierLaPose(9)
      return routeur
    }
    afterEach(() => { vi.mocked(window.confirm).mockRestore?.() })

    it('« Rester » : la question vient AVANT la création, aucune version n’est créée', async () => {
      const routeur = await ouvrir()
      confirmMock.mockResolvedValue(false)
      await userEvent.click(screen.getByTestId(bouton))
      await act(() => new Promise((ok) => setTimeout(ok, 200)))
      expect(confirmMock).toHaveBeenCalledTimes(1)
      expect(ventesApi.reviserDevis).not.toHaveBeenCalled()
      expect(routeur.state.location.pathname).toBe(ATELIER)
      expect(screen.getByTestId(bouton)).toBeEnabled()
    }, 40_000)

    it('« Quitter » : UNE question, une version créée, et elle s’ouvre', async () => {
      const routeur = await ouvrir()
      let creees = null
      confirmMock.mockImplementation(async () => { creees ??= ventesApi.reviserDevis.mock.calls.length; return true })
      await userEvent.click(screen.getByTestId(bouton))
      expect(await screen.findByText('la version 2')).toBeInTheDocument()
      expect(routeur.state.location.pathname).toBe('/ventes/devis/913/design')
      expect(creees).toBe(0)
      expect(confirmMock).toHaveBeenCalledTimes(1)
      expect(ventesApi.reviserDevis).toHaveBeenCalledTimes(1)
    }, 40_000)
  })
})

/* Une réponse qui dépasse le délai n'est pas un échec prouvé : le serveur est RELU avant de parler. */
describe('Lot 69 — délai dépassé : variante, renvoi au retour du réseau, mise à jour du devis lié', () => {
  const EXPIRE = { code: 'ECONNABORTED', message: 'timeout exceeded' }
  const CTX = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_variante')
  const api = () => calepinageApi.calepinages

  /* Le devis porté par une variante : son contexte (`?devis=`) sert le document de la variante, `LAYOUT` une fois écrit. */
  const ouvrirVariante = async () => {
    const serveur = { ecrit: false }
    const { ecrire } = serveurDuDocument()
    api().depuisModele.mockResolvedValue({ data: { id: CTX.calepinage.id, devis: { id: CTX.variante.devis + 1, reference: 'DEV-A' } } })
    api().designContext.mockImplementation(async () => ({
      data: serveur.ecrit ? { ...CTX, geometrie: { ...CTX.geometrie, roof_layout: LAYOUT } } : CTX }))
    api().modifierVariante.mockReset()
    api().modifierVariante.mockResolvedValue({ data: { id: CTX.variante.id } })
    api().syncDevis.mockReset()
    api().syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    serializeLayout.mockReturnValue(LAYOUT)
    rendreDevis(CTX.variante.devis)
    const enregistrer = async () => userEvent.click(await screen.findByRole('button', { name: /Enregistrer la conception/ }, { timeout: 8000 }))
    return { serveur, ecrire, enregistrer }
  }

  it('variante : écriture sans réponse mais faite (le contexte relu la porte) : enregistrée, puis le devis suit', async () => {
    const { serveur, ecrire, enregistrer } = await ouvrirVariante()
    api().modifierVariante.mockImplementation(async () => { serveur.ecrit = true; throw EXPIRE })
    await enregistrer()
    await waitFor(() => expect(api().syncDevis).toHaveBeenCalled(), { timeout: 8000 })
    expect(api().modifierVariante).toHaveBeenCalledTimes(1)
    expect(ecrire).not.toHaveBeenCalled()
    expect(screen.queryByText(MESSAGE_ENREGISTREMENT_EXPIRE)).toBeNull()
  }, 30_000)

  it('variante : le contexte relu porte l’ancien document : échec dit en clair, le devis n’est pas touché', async () => {
    const { enregistrer } = await ouvrirVariante()
    api().modifierVariante.mockRejectedValue(EXPIRE)
    await enregistrer()
    expect(await screen.findByText(MESSAGE_ENREGISTREMENT_EXPIRE, {}, { timeout: 8000 })).toBeInTheDocument()
    expect(api().syncDevis).not.toHaveBeenCalled()
  }, 30_000)

  it('variante : le renvoi au retour du réseau, resté sans réponse mais fait, est relu : « enregistrée »', async () => {
    const { serveur, ecrire, enregistrer } = await ouvrirVariante()
    api().modifierVariante.mockRejectedValueOnce(PANNE_RESEAU).mockImplementation(async () => { serveur.ecrit = true; throw EXPIRE })
    await enregistrer()
    expect(await screen.findByText(/envoi automatique au retour du réseau/)).toBeInTheDocument()
    await revenirEnLigne()
    expect((await screen.findAllByText(/enregistrée au retour du réseau/, {}, { timeout: 8000 })).length).toBeGreaterThan(0)
    expect(api().modifierVariante).toHaveBeenCalledTimes(2)
    expect(ecrire).not.toHaveBeenCalled()
  }, 30_000)

  it('renvoi sans réponse, document du serveur inchangé : la phrase du délai, la connexion n’est pas accusée', async () => {
    const { ecrire } = serveurDuDocument()
    ecrire.mockRejectedValueOnce(PANNE_RESEAU).mockRejectedValue(EXPIRE)
    rendreCalepinage(CTX_CAL.calepinage.id)
    await boutonEnregistrer()
    modifierLaPose(9)
    await userEvent.click(await boutonEnregistrer())
    expect(await screen.findByText(/envoi automatique au retour du réseau/)).toBeInTheDocument()
    await revenirEnLigne()
    expect(await screen.findByText(MESSAGE_ENREGISTREMENT_EXPIRE, {}, { timeout: 8000 })).toBeInTheDocument()
    expect(ecrire).toHaveBeenCalledTimes(2)
  }, 30_000)

  it('mise à jour du devis sans réponse mais faite (l’aperçu relu dit « inchangé ») : aucun échec, un seul envoi', async () => {
    const { enregistrer } = await ouvrirVariante()
    api().syncDevis.mockRejectedValue(EXPIRE)
    api().apercuResync.mockReset()
    api().apercuResync.mockResolvedValue({ data: { inchange: true } })
    await enregistrer()
    await waitFor(() => expect(api().apercuResync).toHaveBeenCalledWith(String(CTX.calepinage.id),
      { params: { devis: CTX.variante.devis }, suppressErrorToast: true }), { timeout: 8000 })
    await act(async () => {})
    expect(screen.queryByText(/resynchronisation du devis impossible|n’apparaît/)).toBeNull()
    expect(api().syncDevis).toHaveBeenCalledTimes(1)
  }, 30_000)

  it('mise à jour du devis sans réponse, l’aperçu relu montre encore des changements : non confirmée, dit en clair', async () => {
    const { enregistrer } = await ouvrirVariante()
    api().syncDevis.mockRejectedValue(EXPIRE)
    api().apercuResync.mockReset()
    api().apercuResync.mockResolvedValue({ data: { inchange: false } })
    await enregistrer()
    expect(await screen.findByText(MESSAGE_SYNC_NON_CONFIRMEE, {}, { timeout: 8000 })).toBeInTheDocument()
  }, 30_000)
})
