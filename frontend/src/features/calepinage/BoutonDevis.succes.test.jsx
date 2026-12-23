import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* P98-02 / P98-06 — l'attente qui continue sur un calepinage occupé, et le succès de la resynchronisation dit. */

vi.mock('../../api/calepinageApi', () => ({
  default: { calepinages: { genererDevis: vi.fn(), syncDevis: vi.fn(), apercuResync: vi.fn(), layout: vi.fn() } },
}))
vi.mock('../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import calepinageApi from '../../api/calepinageApi'
import BoutonDevis from './BoutonDevis'
import { oublierIssuesDevis } from './atelier/contexteAtelier'
import { phraseSuccesDevis, redireSuccesDevis } from './commun/succesDevis'

const DETAIL = exempleContrat('calepinage', 'calepinage_detail')
const DETAIL_VIDE = exempleContrat('calepinage', 'calepinage_detail', 'exemple_vide')
const APERCU = exempleContrat('calepinage', 'calepinage_apercu_resync')
const rendre = (props = {}) => render(
  <MemoryRouter><BoutonDevis calepinageId={DETAIL.id} detail={DETAIL} {...props} /></MemoryRouter>,
)

beforeEach(() => { vi.clearAllMocks(); oublierIssuesDevis(); sessionStorage.clear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('BoutonDevis — attente et succès', () => {
  it('P98-02 — calepinage encore occupé pendant l’attente de simulation : l’attente continue, aucun refus', async () => {
    const refus = (code) => ({ response: { status: 409, data: { detail: 'Simulation.', code } }, config: {} })
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce(refus('simulation_en_cours'))
      .mockRejectedValueOnce(refus('calepinage_occupe'))
      .mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication') })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    rendre({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await vi.advanceTimersByTimeAsync(16000)
    await vi.advanceTimersByTimeAsync(16000)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(3))
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
  })

  it('P98-06 — resynchronisation réussie : les panneaux et le total servis sont dits, et redits après rechargement', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU })
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    const cle = `taqinor.calepinage.succes-devis.${DETAIL.id}`
    const vue = rendre({ onRecharger: vi.fn() })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await userEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))

    const phrase = phraseSuccesDevis(APERCU, null)
    expect(phrase).toContain(`${APERCU.panneaux} panneaux`)
    expect(phrase).toContain('TTC')
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(cle))?.phrase).toBe(phrase))
    vue.unmount()
    redireSuccesDevis(DETAIL.id) // l'atelier rechargé
    expect(sessionStorage.getItem(cle)).toBeNull()
  })
})
