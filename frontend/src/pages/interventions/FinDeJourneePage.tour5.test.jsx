// Nouveau fichier car : le vrai client HTTP et son message commun ; les autres tests de la page doublent l'API entière.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AxiosError } from 'axios'

const toasts = vi.hoisted(() => [])
vi.mock('../../lib/toast', async (vrai) => {
  const v = await vrai()
  return { ...v, toastError: (m) => { toasts.push(m) } }
})
vi.mock('../../lib/monitoring', async () => (await import('../../test/mocksMaJournee')).monitoringMuet())

import api from '../../api/axios'
import { finDeCoupure } from '../../lib/apiError'
import { FinDeJourneePage } from './MaJourneePage'
import { ConfirmContext } from '../../providers/confirm-context'
import { binaryOutbox, fieldOutbox, FIELD_OPS } from '../../features/installations/offline/fieldOutbox'
import { readCache } from '../../features/offlinesync/readCache'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const TOURNEE = exempleContrat('installations', 'ma_tournee_journee')
const ARRET = { ...TOURNEE.stops[0], statut: 'sur_site', retour_depot_le: null, jour_chantier: { n: 2, total: 4 } }
const adaptateur = api.defaults.adapter
let coupe = false

beforeEach(() => {
  coupe = false
  toasts.length = 0
  localStorage.clear()
  finDeCoupure()
  api.defaults.adapter = async (config) => {
    if (coupe) throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    const data = config.url.includes('ma-tournee') ? { ...TOURNEE, stops: [ARRET] } : config.url.includes('historique') ? [] : {}
    return { status: 200, data, headers: {}, config, statusText: '' }
  }
})
afterEach(async () => {
  api.defaults.adapter = adaptateur
  await Promise.all([fieldOutbox.clear(), binaryOutbox.clear(), readCache.vider()])
})

it('T4-FIN-2 — terminer sans réseau, mot compris : gardé et dit ; « Connexion perdue » ne sort jamais', async () => {
  render(
    <ConfirmContext.Provider value={() => Promise.resolve(true)}>
      <MemoryRouter initialEntries={[`/ma-journee/fin-de-journee/${ARRET.id}`]}>
        <Routes><Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes>
      </MemoryRouter>
    </ConfirmContext.Provider>)
  await userEvent.type(await screen.findByLabelText("Note pour l'équipe de demain"), 'Quatre rails')
  coupe = true
  await userEvent.click(screen.getByRole('button', { name: /Terminer la journée/ }))
  expect(await screen.findByText(/Journée terminée à .*Gardé sur le téléphone, envoyé au retour du réseau/)).toBeInTheDocument()
  await waitFor(async () => expect((await fieldOutbox.pending()).map((o) => o.op_type)).toEqual([FIELD_OPS.RETOUR]))
  expect(await binaryOutbox.count()).toBe(1)
  expect(toasts).toEqual([])
})
