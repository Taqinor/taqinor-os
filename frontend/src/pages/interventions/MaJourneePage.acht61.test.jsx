import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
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
import MaJourneePage, { prochaineAction } from './MaJourneePage'
import { ouvrirFiche } from './ouvrirFiche.aide'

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

describe('MaJourneePage — statut que le serveur refusera à ce compte', () => {
  const servir = async (plus) => {
    const { data } = await installationsApi.getMaTournee()
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, stops: [{ ...data.stops[0], ...plus }] } })
    const user = userEvent.setup()
    render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
    await ouvrirFiche(user)
    return within(await screen.findByRole('dialog'))
  }
  const offerts = (fiche) => [...(fiche.queryByLabelText("Statut de l'intervention")?.options ?? [])].map((o) => o.value).filter(Boolean)

  it.each([
    ['accepté', { statut: 'en_route', ecritures: { statut: true } }, ['prete', 'en_route', 'sur_site'], 'En route'],
    ['clé non servie', { statut: 'en_route', ecritures: undefined }, ['prete', 'en_route', 'sur_site'], 'En route'],
    ['refusé', { statut: 'en_route', ecritures: { statut: false } }, [], 'En route'],
    ['terminée, validation refusée', { statut: 'terminee', ecritures: { valider: false } }, ['sur_site', 'terminee'], 'Terminée'],
    ['terminée, validation acceptée', { statut: 'terminee', ecritures: { valider: true } }, ['sur_site', 'terminee', 'validee'], 'Terminée'],
    ['validée, validation refusée', { statut: 'validee', ecritures: { valider: false } }, [], 'Validée'],
  ])('%s : les choix, et le statut toujours lisible', async (_nom, plus, attendus, libelle) => {
    const fiche = await servir(plus)
    expect(offerts(fiche)).toEqual(attendus)
    expect(fiche.getAllByText(libelle).length).toBeGreaterThan(0)
  })

  it.each([
    ['départ', { statut: 'prete' }, 'depart_depot'],
    ['arrivée', { statut: 'en_route' }, 'checkin'],
    ['retour', { statut: 'sur_site', photos_obligatoires_manquantes: 0, signe_le: '2026-08-01T16:00:00Z' }, 'retour'],
  ])('« Prochaine action », %s : absente seulement si ce geste est refusé', (_nom, interv, cle) => {
    expect(prochaineAction({ ...interv, ecritures: { [cle]: false } })).toBeNull()
    expect(prochaineAction({ ...interv, ecritures: { [cle]: true, position: false } }).tab).toBe('trajet')
    expect(prochaineAction(interv).tab).toBe('trajet')
  })
})
