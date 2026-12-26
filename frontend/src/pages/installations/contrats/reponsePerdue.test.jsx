// Réponse perdue pendant un geste d'acte : UN seul message, celui qui dit de vérifier l'acte.
// CHAÎNE RÉELLE : l'onglet Contrats, le vrai `documentsApi`, le vrai intercepteur de
// `api/axios.js` ; seuls le transport et l'affichage du message global sont simulés.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { AxiosError } from 'axios'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { finDeCoupure } from '../../../lib/apiError'

vi.mock('../../../lib/toast', async (original) => ({ ...(await original()), toastError: vi.fn() }))
vi.mock('../../../features/installations/SignaturePad', () => ({ default: () => <div>Zone de signature</div> }))

import { toastError } from '../../../lib/toast'
import api from '../../../api/axios'
import ContratsChantier from './ContratsChantier'

const TITRE = 'Réception des travaux'
const RESPONSABLE = { role: 'responsable', role_nom: 'Commercial responsable', permissions: [] }
const carte = () => screen.getByRole('heading', { name: TITRE }).closest('.contrats-acte')

let adapterAvant
let perdue // l'erreur du transport, une fois le geste parti
let relectureCoupee
let gestes

const transport = async (config) => {
  if (config.method === 'get') {
    if (gestes.length && relectureCoupee) throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    const dossier = structuredClone(exempleContrat('documents', 'dossier_contractuel', 'exemple'))
    if (gestes.length) {
      Object.assign(dossier.actes.find((a) => a.titre === TITRE),
        { statut: 'emis', emis_le: '2026-12-15T09:00:00Z', peut_emettre: false })
    }
    return { status: 200, data: dossier, headers: {}, config, statusText: '' }
  }
  gestes.push(config.url)
  throw new AxiosError(perdue.message, perdue.code, config)
}

const emettre = async () => {
  const user = userEvent.setup()
  render(
    <Provider store={configureStore({ reducer: { auth: () => RESPONSABLE } })}>
      <ContratsChantier installation={{ id: 12 }} />
    </Provider>,
  )
  await screen.findByText(TITRE)
  await user.click(within(carte()).getByRole('button', { name: 'Émettre' }))
  await user.click(await screen.findByRole('button', { name: 'Émettre l’acte' }))
  return within(carte()).findByRole('alert')
}

beforeEach(() => {
  toastError.mockClear()
  finDeCoupure()
  gestes = []
  relectureCoupee = false
  adapterAvant = api.defaults.adapter
  api.defaults.adapter = transport
})
afterEach(() => { cleanup(); api.defaults.adapter = adapterAvant })

describe('Émettre un acte, réponse perdue (chaîne réelle)', () => {
  it.each([
    ['connexion coupée', { message: 'Network Error', code: 'ERR_NETWORK' }],
    ['délai dépassé', { message: 'timeout of 20000ms exceeded', code: 'ECONNABORTED' }],
  ])('%s : seul « vérifiez l’état de l’acte » se lit, aucun « réessayez » par-dessus', async (_, erreur) => {
    perdue = erreur
    const alerte = await emettre()
    expect(alerte).toHaveTextContent('vérifiez l’état de l’acte avant de recommencer')
    expect(gestes).toEqual([expect.stringMatching(/\/emettre\/$/)])
    expect(toastError).not.toHaveBeenCalled()
  })

  it('la relecture échoue aussi : la même phrase le dit, seule', async () => {
    perdue = { message: 'Network Error', code: 'ERR_NETWORK' }
    relectureCoupee = true
    const alerte = await emettre()
    expect(alerte).toHaveTextContent('rechargez la page avant de recommencer')
    expect(toastError).not.toHaveBeenCalled()
  })
})
