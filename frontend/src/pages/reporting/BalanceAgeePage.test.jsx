import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

beforeAll(polyfillResizeObserver)
const exporter = async (choix = /À lire/) => {
  await userEvent.click(await screen.findByRole('button', { name: /Exporter/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: choix }))
}
afterEach(cleanup)

const AVEC_EXPORT = { role: 'responsable', role_nom: 'Comptable', permissions: ['ventes_voir', 'reporting_export'] }
const monter = (auth = AVEC_EXPORT, url = '/') => render(
  <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
    <MemoryRouter initialEntries={[url]}>
      <BalanceAgeePage />
    </MemoryRouter>
  </Provider>,
)

vi.mock('../../api/ventesApi', () => ({
  default: {
    getBalanceAgee: vi.fn(() => Promise.resolve({
      data: [
        {
          client_id: 42, client_nom: 'ACME SARL',
          b0_30: 1000, b31_60: 0, b61_90: 0, b90_plus: 0, total: 1000,
        },
      ],
    })),
    getClientRelevePdf: vi.fn(() => Promise.resolve({ data: new Blob() })),
  },
}))
vi.mock('../../api/importApi', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadXlsx: vi.fn(),
}))
vi.mock('../../api/reportingApi', () => ({
  default: { balanceAgeeXlsx: vi.fn() },
}))

import reportingApi from '../../api/reportingApi'
import { downloadXlsx } from '../../api/importApi'
import ventesApi from '../../api/ventesApi'
import BalanceAgeePage from './BalanceAgeePage'
import { polyfillResizeObserver } from '../../test/selectNatif'

/* VX112 — drill-down « Relancer » depuis la balance âgée vers les relances
   filtrées sur le client (?client=<id>), miroir du ?produit= de
   MouvementsPage. Le PDF « Relevé » reste intact (2ᵉ action de ligne). */
describe('BalanceAgeePage (VX112 — drill-down Relancer)', () => {
  it('affiche un lien « Relancer » vers /ventes/relances?client=<id> et garde le bouton Relevé', async () => {
    monter()

    expect(await screen.findByText('ACME SARL')).toBeInTheDocument()

    const relancerLink = screen.getByRole('link', { name: /Relancer/ })
    expect(relancerLink).toHaveAttribute('href', '/ventes/relances?client=42')

    expect(screen.getByRole('button', { name: /Relevé/ })).toBeInTheDocument()
  })
})

describe('BalanceAgeePage — un export raté le dit (S4)', () => {
  it('affiche le message exact', async () => {
    reportingApi.balanceAgeeXlsx.mockRejectedValue(new Error('500'))
    monter()
    await exporter()
    expect(await screen.findByText("L'export n'a pas pu être fait. Réessayez.")).toBeInTheDocument()
  })
})

describe('BalanceAgeePage — un chargement raté propose de réessayer (S3)', () => {
  it('erreur et Réessayer, ni « 0 » ni liste vide, puis les données', async () => {
    ventesApi.getBalanceAgee.mockRejectedValueOnce(new Error('500'))
    monter()
    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucun encours client')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    await userEvent.click(reessayer)
    expect(await screen.findByText('ACME SARL')).toBeInTheDocument()
  })
})

describe('BalanceAgeePage — export : droit, tranche et nom du serveur (S12, F9)', () => {
  it('sans reporting_export : bouton grisé avec la raison, aucun appel', async () => {
    reportingApi.balanceAgeeXlsx.mockClear()
    monter({ role: 'responsable', role_nom: 'Commercial', permissions: ['ventes_voir'] })
    const bouton = await screen.findByRole('button', { name: /Exporter/ })
    expect(bouton).toBeDisabled()
    expect(bouton.closest('[title]')).toHaveAttribute('title', "Droit d'export du reporting requis")
    expect(reportingApi.balanceAgeeXlsx).not.toHaveBeenCalled()
  })

  it('compte hérité sans rôle fin au palier responsable : bouton actif', async () => {
    monter({ role: 'responsable', permissions: [] })
    expect(await screen.findByRole('button', { name: /Exporter/ })).toBeEnabled()
  })

  it('transmet la tranche choisie et garde le nom de fichier du serveur', async () => {
    const data = new Blob(['x'])
    reportingApi.balanceAgeeXlsx.mockResolvedValue({
      data,
      headers: { 'content-disposition': 'attachment; filename="balance-agee-2027-01-01-0-30.xlsx"' },
    })
    monter(AVEC_EXPORT, '/?bucket=0_30')
    await exporter()
    expect(reportingApi.balanceAgeeXlsx).toHaveBeenCalledWith('0_30', 'lire')
    await vi.waitFor(() => expect(downloadXlsx)
      .toHaveBeenCalledWith(data, 'balance-agee-2027-01-01-0-30.xlsx'))
  })
})

describe('BalanceAgeePage — le plus gros dû d’abord (F24)', () => {
  it('trie par « Total dû » décroissant', async () => {
    const ligne = (client_id, client_nom, total) => ({
      client_id, client_nom, b0_30: total, b31_60: 0, b61_90: 0, b90_plus: 0, total,
    })
    ventesApi.getBalanceAgee.mockResolvedValueOnce({
      data: [ligne(1, 'Petit', '100.00'), ligne(2, 'Gros', '9000.00'), ligne(3, 'Moyen', '500.00')],
    })
    monter()
    await screen.findByText('Gros')
    const noms = screen.getAllByText(/^(Petit|Gros|Moyen)$/).map((e) => e.textContent)
    expect(noms).toEqual(['Gros', 'Moyen', 'Petit'])
  })
})

describe('BalanceAgeePage — date d’arrêté et TTC (S1, S2)', () => {
  it('écrit « Situation au JJ/MM/AAAA » et « TTC »', async () => {
    monter()
    await screen.findByText('ACME SARL')
    expect(screen.getByText(/Situation au \d{2}\/\d{2}\/\d{4} · montants TTC/)).toBeInTheDocument()
  })
})
