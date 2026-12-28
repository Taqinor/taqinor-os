import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ACAL93 (C-ACAL-115) — le bandeau « Lecture seule » de l'atelier OFFRE
   « Réviser (v2) » quand le serveur dit `revision_possible` (design-context du
   calepinage, ACAL36). UNE seule fonction de révision : `reviserEtOuvrir`
   (features/ventes/reviserDevis.js) — jamais masquée par rôle, jamais refusée.
   La charge vient de l'exemple COMMITTÉ `exemple_accepte` (PACT13). */

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))
const reviserMock = vi.hoisted(() => vi.fn())
vi.mock('../../features/ventes/reviserDevis', () => ({
  reviserEtOuvrir: (...a) => reviserMock(...a),
}))

import '../../test/toitureDesignHarnessCalepinage'
import { navigateMock } from '../../test/toitureDesignHarnessNavigation'
import { initRoofToolPro8, rendreCalepinage, reinitialiserBoot }
  from '../../test/toitureDesignHarness'
import calepinageApi from '../../api/calepinageApi'
import BandeauDevisLie from '../../features/calepinage/atelier/coque/BandeauDevisLie'
import { MESSAGE_RIEN_A_CHANGER } from '../../features/calepinage/BoutonDevis'

const CTX = exempleContrat('calepinage', 'calepinage_design_context')
const CTX_ACCEPTE = exempleContrat('calepinage', 'calepinage_design_context',
  'exemple_accepte')

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserBoot()
})
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear() })

describe('ToitureDesign — Réviser depuis la lecture seule (ACAL93)', () => {
  it('calepinage lié à un accepté : Réviser visible et appelle reviserEtOuvrir', async () => {
    expect(CTX_ACCEPTE.revision_possible).toBe(true)
    expect(CTX_ACCEPTE.modifiable).toBe(false)
    calepinageApi.calepinages.designContext.mockResolvedValue({
      data: { ...CTX_ACCEPTE, carte: CTX.carte },
    })
    reviserMock.mockImplementation(async ({ onApres, navigate }) => {
      const v2 = { id: 913, reference: 'DEV-202610-0001-V2' }
      onApres?.(v2)
      navigate(`/ventes/devis/nouveau?edit=${v2.id}`)
      return v2
    })

    rendreCalepinage(CTX_ACCEPTE.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByTestId('pv20-lecture-seule'))
      .toHaveTextContent(CTX_ACCEPTE.raison_lecture_seule)

    await userEvent.click(await screen.findByTestId('acal-reviser-lecture-seule'))

    await waitFor(() => expect(reviserMock).toHaveBeenCalledTimes(1))
    const [{ devis }] = reviserMock.mock.calls[0]
    expect(devis.id).toBe(CTX_ACCEPTE.calepinage.devis_lie.id)
    // La V2 s'ouvre sur sa CONCEPTION.
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis/913/design')
  })

  // P95-10 — le directeur garde l'atelier ouvert, mais lit le MÊME motif que le responsable et trouve « Réviser » ici.
  it('passe-outre : conception franchissable → atelier ouvert, le bandeau dit le motif, « Réviser » et « Passer outre »', async () => {
    // Le contrat sert `conception_franchissable: false` (compte non Directeur) ;
    // l'écran lit CE booléen du serveur, jamais une règle redéduite du statut.
    expect(CTX_ACCEPTE.calepinage.devis_lie.conception_franchissable).toBe(false)
    calepinageApi.calepinages.get.mockResolvedValue(reponseContrat('calepinage', 'calepinage_detail'))
    calepinageApi.calepinages.designContext.mockResolvedValue({
      data: {
        ...CTX_ACCEPTE, carte: CTX.carte,
        calepinage: {
          ...CTX_ACCEPTE.calepinage,
          devis_lie: { ...CTX_ACCEPTE.calepinage.devis_lie, conception_franchissable: true },
        },
      },
    })
    rendreCalepinage(CTX_ACCEPTE.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { level: 1 }))
      .toHaveTextContent(CTX_ACCEPTE.calepinage.titre)
    expect(screen.queryByTestId('pv20-lecture-seule')).toBeNull()
    expect(screen.getByRole('button', { name: /Enregistrer le calepinage/ })).toBeInTheDocument()
    const bandeau = await screen.findByTestId('cal-devis-fige-directeur')
    expect(bandeau).toHaveTextContent(CTX_ACCEPTE.raison_lecture_seule)
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { inchange: true } })
    expect(screen.queryByRole('dialog', { name: 'Avancé' })).toBeNull()
    await userEvent.click(within(bandeau).getByRole('button', { name: 'Passer outre : resynchroniser le devis accepté' }))
    // Le geste passe par LE bouton d'« Avancé » : la feuille s'ouvre, l'aperçu est lu, l'écran répond.
    expect(await screen.findByRole('dialog', { name: 'Avancé' })).toBeInTheDocument()
    expect(await screen.findByText(MESSAGE_RIEN_A_CHANGER, {}, { timeout: 15000 })).toBeInTheDocument()
    await userEvent.click(within(bandeau).getByTestId('acal-reviser-lecture-seule'))
    await waitFor(() => expect(reviserMock).toHaveBeenCalledTimes(1))
    expect(reviserMock.mock.calls[0][0].devis.id).toBe(CTX_ACCEPTE.calepinage.devis_lie.id)
  })

  // P95-02 — devis ENVOYÉ : l'atelier reste modifiable, et chaque étape dit que les changements n'entrent pas dans ce devis.
  it('P95-02 — devis envoyé : dit sur toutes les étapes ; un brouillon ne dit rien', { timeout: 60000 }, async () => {
    const envoye = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_envoye')
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: { ...envoye, carte: CTX.carte } })
    rendreCalepinage(envoye.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    await screen.findByTestId('cal-devis-envoye')
    expect(screen.queryByTestId('pv20-lecture-seule')).toBeNull()
    for (const etape of ['toit', 'panneaux', 'electrique', 'resultats', 'documents']) {
      await userEvent.click(screen.getByTestId(`cal-etape-${etape}`))
      await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', etape))
      expect(screen.getByTestId('cal-devis-envoye')).toHaveTextContent(
        `Le devis ${envoye.calepinage.devis_lie.reference} est chez le client et ne change plus : vos changements n’y entrent que par une nouvelle version.`)
    }
    cleanup()
    expect(CTX.calepinage.devis_lie.statut).toBe('brouillon')
    expect(render(<BandeauDevisLie contexte={CTX} />).container).toBeEmptyDOMElement()
    expect(render(<BandeauDevisLie contexte={envoye} />).container).not.toBeEmptyDOMElement()
  })

  // ACAL351 S-H — devis lié ACCEPTÉ, Directeur qui peut passer outre (`true`) ou non : « Devis accepté : lecture seule »
  // se LIT dans le bandeau du projet et « Resynchroniser le devis » n'y est plus le bouton principal.
  it.each([false, true])('ACAL351 — accepté (franchissable %s) : lecture seule dite, aucun bouton principal', async (franchi) => {
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: { ...CTX_ACCEPTE, carte: CTX.carte, calepinage: {
      ...CTX_ACCEPTE.calepinage, devis_lie: { ...CTX_ACCEPTE.calepinage.devis_lie, conception_franchissable: franchi } } } })
    rendreCalepinage(CTX_ACCEPTE.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    const barre = await screen.findByTestId('cal-barre-projet')
    expect(within(barre).queryByTestId('cal-generer-devis-haut')).toBeNull()
    // ACAL2181 (fc2a5cbf69) — le motif est écrit en deux morceaux (le second cède quand la place manque) : la phrase entière reste dite.
    await waitFor(() => expect(barre).toHaveTextContent('Devis accepté : lecture seule'))
    expect(within(barre).getByTitle('Devis accepté : lecture seule')).toBeVisible()
  })

  it('révision impossible : aucun bouton Réviser dans le bandeau', async () => {
    calepinageApi.calepinages.designContext.mockResolvedValue({
      data: { ...CTX_ACCEPTE, carte: CTX.carte, revision_possible: false },
    })
    rendreCalepinage(CTX_ACCEPTE.calepinage.id)
    await screen.findByTestId('pv20-lecture-seule')
    expect(screen.queryByTestId('acal-reviser-lecture-seule')).toBeNull()
  })

  // P89-3 — le Technicien dessinait, puis « Enregistrer » répondait 403. Le droit est SERVI (`permissions.peut_modifier`).
  it.each([true, false])('P89-3 — droit de modifier servi : %s → atelier ouvert ou en lecture seule', async (peut) => {
    expect(CTX.modifiable).toBe(true)
    expect(CTX.permissions.peut_modifier).toBe(true)
    calepinageApi.calepinages.designContext.mockResolvedValue({
      data: { ...CTX, permissions: { peut_modifier: peut, peut_relever: true } } })
    rendreCalepinage(CTX.calepinage.id)
    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    await screen.findByTestId('cal-barre-projet')
    const inerte = (id) => document.getElementById(id).closest('[inert]') != null
    const enregistrer = () => screen.queryByRole('button', { name: /Enregistrer le calepinage/ })
    if (peut) {
      expect(screen.queryByTestId('pv20-lecture-seule')).toBeNull()
      expect(enregistrer()).not.toBeNull()
      expect(['rp9-clear', 'rp9-obstacle', 'rp9-layout-toggle'].map(inerte)).toEqual([false, false, false])
      return
    }
    expect(await screen.findByTestId('pv20-lecture-seule')).toHaveTextContent(
      'Vous consultez ce calepinage : seul un compte qui gère les calepinages (commercial ou direction) peut le modifier.')
    expect(enregistrer()).toBeNull()
    // Dessiner et poser : inertes. Mesurer et regarder le soleil : ouverts.
    expect(['rp9-clear', 'rp9-obstacle', 'rp9-layout-toggle'].map(inerte)).toEqual([true, true, true])
    expect(['rp9-mesure-distance', 'rp9-sun-hour'].map(inerte)).toEqual([false, false])
  })

  // P89-1 — le bandeau est BRANCHÉ dans l'atelier : le relevé 12,6 × 8,1 d'un toit dessiné 12 × 8 s'y dit.
  it('P89-1 — un relevé qui diffère du toit dessiné se dit dans l’atelier', async () => {
    const cote = (nom, valeur) => ({ nom, total_mesure: null, tolerance_m: null, cotes: [{ nom, valeur }] })
    const [lng, lat] = [1 / (111320 * Math.cos((33.5 * Math.PI) / 180)), 1 / 111320]
    Object.assign(calepinageApi.calepinages, {
      releve: vi.fn().mockResolvedValue({ data: { releve_courant_id: 9,
        releves: [{ id: 9, releve_le: '2026-12-18', chaines: [cote('Longueur', 12.6), cote('Largeur', 8.1)] }] } }),
      layout: vi.fn().mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'z1',
        vertices: [[0, 0], [12, 0], [12, 8], [0, 8]].map(([x, y]) => [-7.6 + x * lng, 33.5 + y * lat]) }] } } }),
    })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: CTX })
    rendreCalepinage(CTX.calepinage.id)
    expect(await screen.findByTestId('cal-releve-differe')).toHaveTextContent('le toit dessiné fait 12,0 × 8,0 m')
  })
})
