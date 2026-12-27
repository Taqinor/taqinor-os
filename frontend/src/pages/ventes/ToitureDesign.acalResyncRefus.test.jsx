import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   Lot 2 critique #23 / #29 — « Enregistrer la conception » sur la route devis :
   la conception EST enregistrée ; un refus de la resynchro du devis lié se lit
   avec le motif SERVEUR décodé (`refusDevis.js`), jamais « données du tracé
   invalides » ; un refus ÉLECTRIQUE (422) liste les bloquants et offre
   « Passer outre » à un approbateur (droit servi par le détail).
   ========================================================================== */

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

import '../../test/toitureDesignHarnessCalepinage'
import { rendreDevis, reinitialiserBootMinimal } from '../../test/toitureDesignHarness'
import calepinageApi from '../../api/calepinageApi'
import { MESSAGE_RIEN_A_CHANGER } from '../../features/calepinage/BoutonDevis'

const CTX = exempleContrat('calepinage', 'calepinage_design_context')
const DEVIS_ID = CTX.calepinage.devis_lie.id
const CAL = String(CTX.calepinage.id)
const APPROBATION = 'Approbation à jour exigée avant de générer ou resynchroniser le devis'
const REFUS_422 = {
  response: {
    status: 422,
    data: {
      detail: "Le verdict électrique est bloquant : le devis n'est pas resynchronisé.",
      electrique: {
        verdict: 'bloquant',
        bloquants: [{ code: 'ISC', libelle: 'Isc cumulé hors spécification', detail: 'MPPT 1' }],
        derogation_possible: true,
      },
    },
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserBootMinimal()
  calepinageApi.calepinages.depuisModele.mockResolvedValue({ data: { id: CTX.calepinage.id } })
  calepinageApi.calepinages.designContext.mockResolvedValue(
    reponseContrat('calepinage', 'calepinage_design_context'))
  calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: [] })
  calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_ecarts_devis', 'exemple_sans_ecart') })
  calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
    { data: { inchange: false, version: 4, empreinte_document: 'b'.repeat(64) } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

/** ae82388ee6 — « Resynchroniser » n'enregistre qu'une scène RETOUCHÉE : le geste (ACAL1661), puis sa retouche. */
function scenePilotee(api = {}) {
  const scene = vi.fn(() => ({ version: 2, zones: [] }))
  reinitialiserBootMinimal({ serializeLayout: scene, ...api })
  return (panneaux) => {
    fireEvent.pointerDown(document.body)
    scene.mockReturnValue({ version: 2, zones: [{ id: 'z1', neededAuto: false, neededPanels: panneaux }] })
  }
}

async function enregistrer() {
  rendreDevis(DEVIS_ID)
  await userEvent.click(await screen.findByRole('button', { name: /Enregistrer la conception/ }))
}

describe('Resynchro du devis lié refusée — motif serveur décodé', () => {
  it('400 {approbation} : « Conception enregistrée — devis non resynchronisé : <raison> »', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue(
      { response: { status: 400, data: { approbation: [APPROBATION] } } })
    await enregistrer()
    expect(await screen.findByTestId('cal-erreur-enregistrement')).toHaveTextContent(
      `Conception enregistrée — devis non resynchronisé : ${APPROBATION}`)
  })

  it('panne réseau : resynchronisation impossible (réseau)', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue(new Error('Network Error'))
    await enregistrer()
    expect(await screen.findByTestId('cal-erreur-enregistrement')).toHaveTextContent(
      'Conception enregistrée — resynchronisation du devis impossible (réseau)')
  })

  it('422 électrique, approbateur : bloquants listés puis « Passer outre » relance avec le motif', async () => {
    calepinageApi.calepinages.syncDevis
      .mockRejectedValueOnce(REFUS_422)
      .mockResolvedValueOnce({ data: { inchange: false, avertissements: [] } })
    calepinageApi.calepinages.get.mockResolvedValue(
      { data: { id: CTX.calepinage.id, permissions: { peut_deroger: true } } })
    await enregistrer()

    expect(await screen.findByTestId('cal-sync-bloquant'))
      .toHaveTextContent('Isc cumulé hors spécification')
    await userEvent.click(screen.getByTestId('cal-sync-passer-outre'))
    expect(await screen.findByTestId('cal-sync-motif-erreur'))
      .toHaveTextContent('Saisissez le motif de la dérogation.')
    await userEvent.type(screen.getByTestId('cal-sync-motif'), 'Validé par le BE')
    await userEvent.click(screen.getByTestId('cal-sync-passer-outre'))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenLastCalledWith(
      CAL, { derogation_electrique: { motif: 'Validé par le BE' } }))
    await waitFor(() => expect(screen.queryByTestId('cal-sync-bloquants')).not.toBeInTheDocument())
  })

  // ACAL1320 (D-ACAL-73) — « Resynchroniser le devis » range la conception SANS toucher au devis (plus de
  // resynchro cachée dans l'enregistrement), puis lit l'aperçu : refusé, l'écran dit le motif du serveur et
  // rien n'est resynchronisé (ex-R2-23, où l'enregistrement resynchronisait avant de demander).
  it('ACAL1320 — « Resynchroniser » : conception rangée sans le devis, aperçu refusé ⇒ le motif du serveur, aucun sync-devis', async () => {
    calepinageApi.calepinages.apercuResync.mockRejectedValue(
      { response: { status: 400, data: { approbation: [APPROBATION] } } })
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    const retoucher = scenePilotee()
    rendreDevis(DEVIS_ID)
    const bouton = await screen.findByTestId('cal-resynchroniser-devis', {}, { timeout: 15000 })
    await waitFor(() => expect(bouton).toBeEnabled())
    retoucher(9)
    await userEvent.click(bouton)
    const refus = await screen.findByTestId('cal-devis-refus')
    expect(refus).toHaveTextContent(APPROBATION)
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalledTimes(1)
    expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1)
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  // Lot 69 — « garder le devis » : le dossier est relu sans recharger la page, et le dessin garde SON jeton d'écriture.
  it('« garder le devis » : dossier relu, page jamais rechargée, un dessin changé ailleurs reste protégé', async () => {
    const lie = { ...CTX.calepinage.devis_lie, statut: 'brouillon' }
    const servi = (empreinte) => ({ data: { ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie },
      geometrie: { ...CTX.geometrie, empreinte_document: empreinte } } })
    const detail = exempleContrat('calepinage', 'calepinage_detail')
    const ecarts = exempleContrat('calepinage', 'calepinage_ecarts_devis')
    const api = calepinageApi.calepinages
    api.designContext.mockResolvedValue(servi('c'.repeat(64)))
    api.get.mockResolvedValue({ data: { ...detail, devis: { ...detail.devis, ...lie, signe: false } } })
    api.ecartsDevis.mockResolvedValue({ data: { ...ecarts, ecarts: ecarts.ecarts.slice(0, 1) } })
    api.arbitrerDevis.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_ecarts_devis', 'exemple_sans_ecart') })
    api.apercuResync.mockResolvedValue(reponseContrat('calepinage', 'calepinage_apercu_resync'))
    const retoucher = scenePilotee()
    rendreDevis(DEVIS_ID)
    const carte = await screen.findByTestId('cal-ecarts-devis', {}, { timeout: 15000 })
    await waitFor(() => expect(screen.getByTestId('cal-resynchroniser-devis')).toBeEnabled())
    const lectures = api.designContext.mock.calls.length
    api.designContext.mockResolvedValue(servi('d'.repeat(64))) // entre-temps, un autre poste a changé le dessin
    await userEvent.click(within(carte).getAllByRole('radio', { hidden: true })[0])
    await userEvent.click(within(carte).getByRole('button', { name: 'Garder ce choix et mettre à jour', hidden: true }))
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument() // la page n'a pas été rechargée
    expect(api.arbitrerDevis.mock.calls[0][1]).toEqual({ garde: { onduleur: 'devis' }, jeton: ecarts.jeton })
    expect(api.designContext.mock.calls.length).toBe(lectures + 1)
    retoucher(9)
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer la conception/ }))
    await waitFor(() => expect(api.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalledTimes(1))
    expect(api.enregistrerLayoutCalepinageConditionnel.mock.calls[0][2]).toBe('c'.repeat(64))
  })

  // Revue du 26/11 (D-ACAL-73, « le dire AVANT » quel que soit le bouton) — devis lié ENVOYÉ : « Enregistrer la
  // conception » range la conception SANS corriger le devis (plus aucun sync-devis) et renvoie à la carte.
  it('Revue — devis envoyé : « Enregistrer la conception » ne corrige pas le devis, l’écran renvoie à « Resynchroniser »', async () => {
    const lie = { ...CTX.calepinage.devis_lie, statut: 'envoye' }
    calepinageApi.calepinages.designContext.mockResolvedValue(
      { data: { ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie } } })
    // Jamais enregistrée (aucune version servie) : l'état est inconnu, le bouton est offert (D-ACAL-180).
    calepinageApi.calepinages.get.mockResolvedValue({ data: { id: CTX.calepinage.id } })
    await enregistrer()
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(/Le devis envoyé n’est pas modifié par l’enregistrement/)).toBeInTheDocument()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  // Passe-outre du directeur (vague 2) — même règle pour un devis ACCEPTÉ dont le Directeur a passé outre le gel :
  // l'enregistrement rejoué après « Passer outre » range la conception, jamais il ne corrige le devis lui-même.
  it('Passe-outre — devis accepté : l’enregistrement passé outre ne corrige pas le devis, l’écran renvoie à « Resynchroniser »', async () => {
    const lie = { ...CTX.calepinage.devis_lie, statut: 'accepte', conception_franchissable: true }
    calepinageApi.calepinages.designContext.mockResolvedValue(
      { data: { ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie } } })
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: false, version: 4, empreinte_document: 'b'.repeat(64) }, config: { _passeOutre: true } })
    // Jamais enregistrée (aucune version servie) : l'état est inconnu, le bouton est offert (D-ACAL-180).
    calepinageApi.calepinages.get.mockResolvedValue({ data: { id: CTX.calepinage.id } })
    await enregistrer()
    await waitFor(() => expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(/Le devis accepté n’est pas modifié par l’enregistrement/)).toBeInTheDocument()
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  // P95-07 — le directeur, devis ACCEPTÉ : « Passer outre : resynchroniser le devis accepté ». Sans retouche, rien n'est
  // écrit (ni conception, ni devis) et l'écran le dit ; avec retouche, le geste va jusqu'au devis ou dit pourquoi non.
  describe('P95-07 — passe-outre du directeur sur un devis accepté', () => {
    const ouvrirEnDirecteur = async (api) => {
      localStorage.setItem('calepinage.mode_expert.anonyme', '1')
      const lie = { ...CTX.calepinage.devis_lie, statut: 'accepte', conception_franchissable: true, a_jour: false }
      calepinageApi.calepinages.designContext.mockResolvedValue(
        { data: { ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie } } })
      calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
        { data: { inchange: false, version: 4, empreinte_document: 'b'.repeat(64) }, config: { _passeOutre: true } })
      calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
      const retoucher = scenePilotee(api)
      rendreDevis(DEVIS_ID)
      const bouton = await screen.findByTestId('cal-resynchroniser-devis', {}, { timeout: 15000 })
      await waitFor(() => expect(bouton).toBeEnabled())
      expect(bouton).toHaveTextContent(/^Passer outre/)
      return { bouton, retoucher }
    }
    afterEach(() => localStorage.clear())

    it('sans retouche : aucune écriture (conception, image, devis), l’écran dit qu’il n’y a rien à changer', async () => {
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { inchange: true } })
      const { bouton } = await ouvrirEnDirecteur()
      await userEvent.click(bouton)
      expect(await screen.findByText(MESSAGE_RIEN_A_CHANGER)).toBeInTheDocument()
      expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).not.toHaveBeenCalled()
      expect(calepinageApi.calepinages.envoyerImage).not.toHaveBeenCalled()
      expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    })

    it('avec retouche : la conception est rangée, l’aperçu est lu, le devis n’est corrigé qu’à la confirmation', async () => {
      calepinageApi.calepinages.apercuResync.mockResolvedValue(reponseContrat('calepinage', 'calepinage_apercu_resync'))
      calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
      const { bouton, retoucher } = await ouvrirEnDirecteur()
      retoucher(9)
      await userEvent.click(bouton)
      const confirmer = await screen.findByTestId('cal-devis-resync-confirmer')
      expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalledTimes(1)
      expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
      await userEvent.click(confirmer)
      await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
    })

    // P95-08 — la réponse donnée à l'enregistrement vaut pour l'image du MÊME geste : envoyée d'emblée en passe-outre, elle
    // ne revient plus en 409 marqué, donc ne rouvre plus « Passer outre en tant que directeur ? ».
    it('P95-08 — l’image du même enregistrement part déjà passée outre : aucun second dialogue', async () => {
      calepinageApi.calepinages.apercuResync.mockResolvedValue(reponseContrat('calepinage', 'calepinage_apercu_resync'))
      calepinageApi.calepinages.envoyerImage.mockResolvedValue({ data: {} })
      const { bouton, retoucher } = await ouvrirEnDirecteur({ snapshot: vi.fn(() => 'data:image/png;base64,AAAA') })
      retoucher(9)
      await userEvent.click(bouton)
      await screen.findByTestId('cal-devis-resync-confirmer')
      expect(calepinageApi.calepinages.envoyerImage).toHaveBeenCalledTimes(1)
      expect(calepinageApi.calepinages.envoyerImage.mock.calls[0][2]).toEqual(
        { _passeOutre: true, headers: { 'X-Taqinor-Passe-Outre': 'directeur' } })
    })

    it('avec retouche, devis refusé par le serveur : le motif est écrit, jamais un silence', async () => {
      calepinageApi.calepinages.apercuResync.mockRejectedValue(
        { response: { status: 400, data: { approbation: [APPROBATION] } } })
      const { bouton, retoucher } = await ouvrirEnDirecteur()
      retoucher(9)
      await userEvent.click(bouton)
      expect(await screen.findByTestId('cal-devis-refus')).toHaveTextContent(APPROBATION)
      expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    })
  })

  // D-ACAL-73 (lot 69) — devis ENVOYÉ : l'écran DIT avant d'agir qu'une version 2 sera créée et que le devis
  // envoyé ne change pas, puis seulement « Créer la version 2 » écrit (sync-devis).
  it('ACAL1320 — devis envoyé : l’aperçu annonce la version 2 avant d’agir, sync-devis seulement à la confirmation', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_apercu_resync'))
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    rendreDevis(DEVIS_ID)
    const bouton = await screen.findByTestId('cal-resynchroniser-devis', {}, { timeout: 15000 })
    await waitFor(() => expect(bouton).toBeEnabled())
    await userEvent.click(bouton)
    expect(await screen.findByTestId('cal-devis-resync-statut')).toHaveTextContent(
      'Ce devis a déjà été envoyé : la mise à jour crée une version 2, le devis envoyé ne change pas.')
    expect(screen.getByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Créer la version 2')
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1))
  })

  // Rejeu 23 (1980) — une pose MODIFIÉE vient d'être enregistrée ; « Resynchroniser le devis » la range de nouveau
  // (enregistrement préalable, silencieux) et le serveur répond « inchangé » : c'est vrai depuis la seconde d'avant,
  // pas depuis le devis. L'écran ne dit donc jamais « Conception inchangée » à ce moment-là.
  it('Rejeu 23 — pose modifiée enregistrée puis « Resynchroniser » : jamais « Conception inchangée »', async () => {
    const lie = { ...CTX.calepinage.devis_lie, statut: 'envoye' }
    calepinageApi.calepinages.designContext.mockResolvedValue(
      { data: { ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie } } })
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    calepinageApi.calepinages.apercuResync.mockRejectedValue(
      { response: { status: 400, data: { approbation: [APPROBATION] } } })
    const retoucher = scenePilotee()
    rendreDevis(DEVIS_ID)
    const bouton = await screen.findByTestId('cal-resynchroniser-devis', {}, { timeout: 15000 })
    await waitFor(() => expect(bouton).toBeEnabled())
    retoucher(9)
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer la conception/ }))
    expect(await screen.findByText(/Le devis envoyé n’est pas modifié par l’enregistrement/)).toBeInTheDocument()
    calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel.mockResolvedValue(
      { data: { inchange: true, version: null, empreinte_document: 'b'.repeat(64) } })
    retoucher(10)
    await userEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-refus')).toHaveTextContent(APPROBATION)
    expect(calepinageApi.calepinages.enregistrerLayoutCalepinageConditionnel).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(/Conception inchangée/)).toBeNull()
  })

  it('422 électrique, non approbateur : dérogation réservée', async () => {
    calepinageApi.calepinages.syncDevis.mockRejectedValue(REFUS_422)
    calepinageApi.calepinages.get.mockResolvedValue(
      { data: { id: CTX.calepinage.id, permissions: { peut_deroger: false } } })
    await enregistrer()
    expect(await screen.findByTestId('cal-sync-derogation-reservee'))
      .toHaveTextContent('Dérogation réservée aux approbateurs')
    expect(screen.queryByTestId('cal-sync-passer-outre')).not.toBeInTheDocument()
  })

  // Lot 69 (fondateur 21/12/2026, D-ACAL-73) — le devis lié est devenu ENVOYÉ depuis la lecture du contexte : le serveur
  // n'écrit rien et annonce la version 2 (409 `version_a_confirmer`). L'écran l'annonce, il n'affiche pas une erreur.
  describe('409 version_a_confirmer — la version 2 se dit avant de se créer', () => {
    const SYNC = exempleContrat('calepinage', 'calepinage_publication', 'sync_devis')
    const A_CONFIRMER = { response: { status: 409, data: SYNC.exemple_409_version_a_confirmer } }
    const APERCU = exempleContrat('calepinage', 'calepinage_apercu_resync')

    const annoncer = async () => {
      calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU })
      await enregistrer()
      return screen.findByTestId('cal-devis-resync-apercu')
    }

    it('l’annonce paraît avec « Créer la version 2 », aucune erreur ni conflit, rien confirmé', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValue(A_CONFIRMER)
      await annoncer()
      expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent('le devis envoyé ne change pas')
      expect(screen.getByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Créer la version 2')
      expect(screen.queryByTestId('cal-erreur-enregistrement')).toBeNull()
      expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1)
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    })

    it('« Créer la version 2 » renvoie le jeton de l’aperçu, puis affiche la référence et le lien de la version 2', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValueOnce(A_CONFIRMER)
        .mockResolvedValueOnce({ data: SYNC.exemple_version_creee })
      await annoncer()
      await userEvent.click(screen.getByTestId('cal-devis-resync-confirmer'))
      const lien = await screen.findByTestId('cal-devis-version-creee')
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenLastCalledWith(
        CAL, { apercu_confirme: true, jeton_apercu: APERCU.jeton }, expect.anything())
      expect(lien).toHaveTextContent(SYNC.exemple_version_creee.version_creee.reference)
      expect(lien).toHaveAttribute('href', `/ventes/devis/${SYNC.exemple_version_creee.version_creee.id}`)
    })

    // Lot 69 (v2-reserves) — l'annonce rend la même carte que l'atelier : avec un verdict électrique bloquant elle doit
    // connaître le calepinage (lien « Régler ») et le droit SERVI `peut_deroger` (l'approbateur garde le bouton).
    describe('verdict électrique bloquant annoncé avant le clic', () => {
      const BLOQUE = { ...APERCU, refus_confirmation: {
        code: 'verdict_electrique_bloquant', detail: 'Le verdict électrique est bloquant : le devis n’est pas resynchronisé.',
        derogation_possible: true,
        bloquants: [{ code: 'ISC', libelle: 'Isc cumulé hors spécification', detail: 'MPPT 1', cible: null }],
      } }
      const annoncerBloque = async (peutDeroger) => {
        calepinageApi.calepinages.syncDevis.mockRejectedValue(A_CONFIRMER)
        calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: BLOQUE })
        calepinageApi.calepinages.get.mockResolvedValue({ data: { id: CTX.calepinage.id, permissions: { peut_deroger: peutDeroger } } })
        await enregistrer()
        return screen.findByTestId('cal-devis-resync-apercu')
      }

      it('un approbateur garde « Créer la version 2 »', async () => {
        await annoncerBloque(true)
        expect(await screen.findByTestId('cal-devis-resync-confirmer')).toHaveTextContent('Créer la version 2')
        expect(screen.queryByTestId('cal-devis-resync-refus')).toBeNull()
      })

      it('sans le droit : la phrase du refus et un lien « Régler » qui nomme le calepinage, jamais /undefined', async () => {
        await annoncerBloque(false)
        expect(screen.queryByTestId('cal-devis-resync-confirmer')).toBeNull()
        const lien = await screen.findByTestId('cal-devis-resync-regler')
        expect(lien.getAttribute('href')).toContain(`/calepinage/${CAL}`)
        expect(lien.getAttribute('href')).not.toContain('undefined')
      })
    })

    it('« Annuler » : l’annonce se ferme, aucune confirmation n’est envoyée', async () => {
      calepinageApi.calepinages.syncDevis.mockRejectedValue(A_CONFIRMER)
      await annoncer()
      await userEvent.click(screen.getByTestId('cal-devis-resync-annuler'))
      expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
      expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
    })
  })
})
