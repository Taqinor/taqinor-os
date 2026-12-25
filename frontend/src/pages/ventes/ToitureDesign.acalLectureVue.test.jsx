import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   Lot 2 critique #27 (ACAL37) — un utilisateur qui n'a que le droit de VOIR :
   `POST depuis-modele/` répond 403 ⇒ le calepinage existant est lu sur la
   fiche devis (`GET ventes/devis/<id>/` → `calepinage.id`) et l'atelier
   s'ouvre en LECTURE SEULE ; sans calepinage, un message le dit. Aucune
   écriture.
   ========================================================================== */

vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => false, useIsAdmin: () => false, useCanListAssignableUsers: () => true }))

import {
  CTX_CALEPINAGE_DEVIS as CTX, DEVIS_ID_CALEPINAGE as DEVIS_ID,
} from '../../test/toitureDesignHarnessCalepinage'
import { initRoofToolPro8, rendreCalepinage, rendreDevis, reinitialiserBootMinimal } from '../../test/toitureDesignHarness'
import ventesApi from '../../api/ventesApi'
import calepinageApi from '../../api/calepinageApi'

const INTERDIT = { response: { status: 403, data: { detail: 'Permission refusée.' } } }

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserBootMinimal()
  calepinageApi.calepinages.depuisModele.mockRejectedValue(INTERDIT)
  calepinageApi.calepinages.designContext.mockResolvedValue(
    reponseContrat('calepinage', 'calepinage_design_context'))
  calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: [] })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ACAL37 — droit de voir seulement', () => {
  it('403 ⇒ calepinage lu sur la fiche devis, atelier en lecture seule', async () => {
    ventesApi.getDevisById.mockResolvedValue(
      { data: { id: DEVIS_ID, calepinage: { id: CTX.calepinage.id } } })
    rendreDevis(DEVIS_ID)

    await waitFor(() => expect(initRoofToolPro8).toHaveBeenCalled())
    expect(ventesApi.getDevisById).toHaveBeenCalledWith(String(DEVIS_ID))
    expect(calepinageApi.calepinages.designContext)
      .toHaveBeenCalledWith(String(CTX.calepinage.id))
    expect(await screen.findByTestId('pv20-lecture-seule'))
      .toHaveTextContent('Vous consultez ce calepinage')
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('403 sans calepinage ⇒ message, aucun atelier', async () => {
    ventesApi.getDevisById.mockResolvedValue({ data: { id: DEVIS_ID, calepinage: null } })
    rendreDevis(DEVIS_ID)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Aucune conception pour ce devis — un utilisateur habilité doit la créer.')
    expect(initRoofToolPro8).not.toHaveBeenCalled()
  })
})

describe('FERMETURE — un atelier fermé le dit UNE fois à l’écran', () => {
  const dits = () => ['cal-dossier-archive', 'pv20-lecture-seule', 'cal-bandeau-lecture-seule']
    .flatMap((id) => screen.queryAllByTestId(id).map(() => id))
  const PHRASE = 'Calepinage archivé : restaurez-le avant toute modification.'

  it.each([['motif servi', { raison_lecture_seule: PHRASE }], ['aucun motif servi', { raison_lecture_seule: '' }]])(
    'dossier archivé (%s) : le seul bandeau qui porte « Restaurer », avec la phrase des panneaux', async (_cas, plus) => {
      const contexte = reponseContrat('calepinage', 'calepinage_design_context').data
      calepinageApi.calepinages.designContext.mockResolvedValue({ data: { ...contexte, archive: true, modifiable: false, ...plus } })
      rendreCalepinage(CTX.calepinage.id)
      await screen.findByTestId('cal-dossier-archive', {}, { timeout: 8000 })
      await screen.findByTestId('cal-atelier-panneaux', {}, { timeout: 8000 })
      expect(dits()).toEqual(['cal-dossier-archive'])
      expect(screen.getByTestId('cal-dossier-archive'))
        .toHaveTextContent(`${PHRASE} « Restaurer le dossier », en haut de l’atelier, le rend de nouveau modifiable.`)
      expect(screen.getByTestId('cal-dossier-restaurer')).toBeInTheDocument()
    }, 20000)

  it('variante (atelier d’un devis porté par elle) : un seul bandeau', async () => {
    const contexte = exempleContrat('calepinage', 'calepinage_design_context', 'exemple_variante')
    calepinageApi.calepinages.depuisModele.mockResolvedValue(
      { data: { id: contexte.calepinage.id, devis: { id: CTX.calepinage.devis, reference: 'DEV-A' } } })
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: contexte })
    rendreDevis(contexte.variante.devis)
    await screen.findByTestId('cal-bandeau-lecture-seule', {}, { timeout: 8000 })
    expect(dits()).toEqual(['cal-bandeau-lecture-seule'])
  }, 20000)
})
