import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { raisonRefusStatut } from '../../features/installations/statuses'

/* ACHT61 — la raison EXACTE d'un refus de statut d'intervention (forme réelle
   DRF `{statut: [raisons], error: {…}}`) s'affiche sous le Select de « Ma
   journée », avec UN seul toast. Le pont axios (toast automatique de tout
   appel échoué qui n'a pas posé `suppressErrorToast`) est émulé par le faux
   `updateIntervention` : il toaste lui-même si l'appelant n'a pas coupé le
   pont — donc retirer `suppressErrorToast` fait apparaître un toast de plus. */

const RAISON = 'Confirmez « Tout est chargé » dans la liste de préparation avant de quitter « À préparer ».'
const CORPS_REEL = { statut: [RAISON], error: { code: 'invalid', message: 'Validation' } }

vi.mock('../../ui/Toaster', async () => (await import('../../test/mocksMaJournee')).toasterMock)
vi.mock('../../api/installationsApi', async () => ({
  default: {
    ...(await import('../../test/mocksMaJournee')).panneauxRejetes(),
    getMaTournee: vi.fn(),
    updateIntervention: vi.fn((id, data, config) => {
      const err = { response: { status: 400, data: CORPS_REEL } }
      if (!config?.suppressErrorToast) toastMock.error('Requête invalide.') // pont axios
      return Promise.reject(err)
    }),
    getInterventions: vi.fn(() => Promise.reject(new Error('non mocké'))),
  },
}))
vi.mock('../../ui', async (importActual) => (
  (await import('../../test/selectNatif')).avecSelectNatif(await importActual())
))

import installationsApi from '../../api/installationsApi'
import { reponseContrat } from '../../test/fixtures/contractSamples'
import { toastMock } from '../../test/mocksMaJournee'
import MaJourneePage from './MaJourneePage'

const todayISO = () => {
  const d = new Date()
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

beforeEach(() => {
  const contrat = reponseContrat('installations', 'ma_tournee_journee')
  installationsApi.getMaTournee.mockResolvedValue({
    data: {
      ...contrat.data,
      stops: [{
        ...contrat.data.stops[0],
        id: 7, statut: 'a_preparer', client_nom: 'Client Sept', site_lat: null, site_lng: null,
        type_intervention: 'pose', date_prevue: todayISO(),
      }],
    },
  })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

// fid-tel-2 (D-CHL5-19) — le nom de l'arrêt mène à « Sur le toit » ; la fiche
// complète de l'arrêt en cours s'ouvre par « Photo rapide », dans le pli.
async function ouvrirFiche(user) {
  const pli = await screen.findByRole('button', { name: 'Carte et liste du jour' })
  // Une feuille Radix démontée ouverte (test précédent) laisse le corps inerte.
  document.body.style.pointerEvents = ''
  await user.click(pli)
  await user.click(screen.getByRole('button', { name: 'Photo rapide' }))
}
describe('raisonRefusStatut — ACHT61', () => {
  it('lit la forme réelle {statut: [raisons]}', () => {
    expect(raisonRefusStatut({ response: { data: CORPS_REEL } })).toBe(RAISON)
  })
  it('repli sur transition_block_reason puis detail, sinon null', () => {
    expect(raisonRefusStatut({ response: { data: { transition_block_reason: 'X' } } })).toBe('X')
    expect(raisonRefusStatut({ response: { data: { detail: 'Y' } } })).toBe('Y')
    expect(raisonRefusStatut({ response: { data: {} } })).toBeNull()
    expect(raisonRefusStatut(new Error('réseau'))).toBeNull()
  })
})

describe('MaJourneePage — ACHT61 raison exacte, un seul toast', () => {
  it('le changement manuel affiche la raison sous le Select sans toast doublé', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await ouvrirFiche(user)
    await user.selectOptions(await screen.findByLabelText("Statut de l'intervention"), 'prete')

    const indice = await screen.findByTestId('mj-indice-statut')
    expect(indice).toHaveTextContent(RAISON)
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(1))
    expect(toastMock.error).toHaveBeenCalledWith(RAISON)
    expect(installationsApi.updateIntervention).toHaveBeenCalledWith(
      7, { statut: 'prete' }, { suppressErrorToast: true })
  })
})
