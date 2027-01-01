import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import CONTRAT_VENTE from '../../../../backend/django_core/apps/facturation/contract_samples/facture_situation_vente.json'

/* La liste des factures : compte, total, recherche et tri gardés dans l'adresse ; une
   facture s'ouvre à côté de la liste avec les MÊMES montants ; au téléphone elle la remplace. */

vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) =>
  ({ ...(await importOriginal()), fetchFactures: () => ({ type: 'ventes/fetchFactures/noop' }) }))
vi.mock('../../api/ventesApi', async (importOriginal) =>
  (await import('../../test/etendreApi')).etendreApi(importOriginal, {
    getFacture: vi.fn(), getRelancesFacture: vi.fn(), relancerFacture: vi.fn(() => Promise.resolve({ data: {} })),
  }))
vi.mock('../../api/axios', async () => (await import('../../test/mocksFicheFacture.js')).axiosVide())
vi.mock('../../api/uxviewsApi', async () =>
  (await import('../../test/mocksVentesEcrans.js')).uxviewsApiVide({ id: 1, ecran: 'ventes.factures' }))
const ecran = vi.hoisted(() => ({ telephone: false }))
vi.mock('../../hooks/useEstTelephone', () => ({ default: () => ecran.telephone }))

import ventesApi from '../../api/ventesApi'
import api from '../../api/axios'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import FactureList from './FactureList'

const facture = (id, client_nom, statut, total_ttc, montant_du, plus = {}) => ({
  id, reference: `FAC-202612-000${id}`, client: id, client_nom, statut, total_ttc, montant_du,
  montant_paye: String(Number(total_ttc) - Number(montant_du)), type_facture: 'acompte', encaissable: true,
  date_emission: '2026-12-01', date_echeance: '2099-01-31', jours_retard: 0, paiements: [], ...plus,
})
const FACTURES = [
  facture(1, 'Mme Hind Squalli', 'emise', '67000.00', '37000.00', {
    devis: 388, paiements: [{ id: 9, montant: '30000.00', mode_display: 'Chèque', date_paiement: '2026-12-21', statut: 'encaisse' }],
  }),
  facture(2, 'M. Karim Bennis', 'en_retard', '25950.00', '25950.00', { jours_retard: 12, date_echeance: '2026-12-20' }),
  facture(3, 'Riad Zellige', 'payee', '37800.00', '0.00'),
  facture(4, 'Ferme Oulad Zidane', 'annulee', '40000.00', '0.00'),
]

const Adresse = () => <output data-testid="adresse">{useLocation().search}</output>
const adresse = () => screen.getByTestId('adresse').textContent
function ouvrir(search = '') {
  const store = configureStore({
    reducer: {
      ventes: (s = { factures: FACTURES, loading: false, error: null }) => s,
      auth: (s = { role: 'admin', permissions: ['encaisser'] }) => s,
    },
  })
  return render(
    <Provider store={store}><MemoryRouter initialEntries={[`/ventes/factures${search}`]}>
      <ThemeProvider><FactureList /><Adresse /></ThemeProvider>
    </MemoryRouter></Provider>,
  )
}
const clients = () => screen.getAllByRole('row').slice(1).map((l) => FACTURES.find((f) => l.textContent.includes(f.client_nom)).id)
const fiche = () => screen.getByTestId('facture-panneau')

beforeEach(() => {
  vi.clearAllMocks()
  ecran.telephone = false
  ventesApi.getFacture.mockResolvedValue({ data: CONTRAT_VENTE.exemple })
  ventesApi.getRelancesFacture.mockResolvedValue({ data: [] })
  api.get.mockResolvedValue({ data: [] })
})

describe('Factures — la liste', () => {
  it('les plus en retard d’abord, le reste à payer de la vue en tête, une annulée à part', () => {
    ouvrir()
    expect(clients()).toEqual([2, 1, 3])
    expect(screen.getByTestId('factures-total')).toHaveTextContent(/^3 factures, reste à payer 62\s950\sMAD$/)
    for (const nom of ['Toutes 3', 'En retard 1', 'À payer 2', 'Payées 1', 'Annulées 1']) {
      expect(screen.getByRole('tab', { name: nom })).toBeInTheDocument()
    }
  })

  it('onglet, recherche et tri s’écrivent dans l’adresse, et le total les suit', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('tab', { name: 'À payer 2' }))
    await user.click(screen.getByRole('button', { name: 'Reste à payer' }))
    expect(clients()).toEqual([1, 2])
    await user.type(screen.getByRole('searchbox'), 'bennis')
    expect(clients()).toEqual([2])
    expect(screen.getByTestId('factures-total')).toHaveTextContent(/^1 facture, reste à payer 25\s950\sMAD$/)
    expect(Object.fromEntries(new URLSearchParams(adresse()))).toEqual({ vue: 'a_payer', tri: '-reste', q: 'bennis' })
  })

  it('la même adresse rend la même liste', () => {
    ouvrir('?vue=a_payer&tri=client')
    expect(clients()).toEqual([2, 1])
    expect(screen.getByRole('tab', { name: /^À payer/ })).toHaveAttribute('data-state', 'active')
  })
})

describe('Factures — la fiche à côté', () => {
  it('s’ouvre avec la liste encore là et dit les mêmes montants que la ligne', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('button', { name: 'Mme Hind Squalli' }))
    expect(adresse()).toBe('?id=1')
    expect(clients()).toEqual([2, 1, 3])
    const ligne = screen.getByRole('button', { name: 'Mme Hind Squalli' }).closest('tr')
    expect(ligne).toHaveTextContent(/37\s000\sMAD/)
    expect(fiche()).toHaveTextContent(/Montant de la facture67\s000\sMAD/)
    expect(fiche()).toHaveTextContent(/Chèque du 21\/12.*30\s000\sMAD/)
    expect(fiche()).toHaveTextContent(/Reste sur cette facture37\s000\sMAD/)
    expect(await within(fiche()).findByText('Toute la vente')).toBeInTheDocument()
    await waitFor(() => expect(fiche()).toHaveTextContent(/Total du devis49\s000\sMAD/))
    expect(within(fiche()).getByRole('link', { name: /DEV-202610-0021/ })).toHaveAttribute('href', '/ventes/devis?devis=388')
  })

  it('suivante et précédente suivent l’ordre de la liste ; Fermer rend la liste', async () => {
    const user = userEvent.setup()
    ouvrir('?id=2')
    expect(within(fiche()).getByText('1 sur 3')).toBeInTheDocument()
    expect(within(fiche()).getByRole('button', { name: 'Facture précédente' })).toBeDisabled()
    await user.click(within(fiche()).getByRole('button', { name: 'Facture suivante' }))
    expect(within(fiche()).getByRole('heading', { name: 'Mme Hind Squalli' })).toBeInTheDocument()
    await user.click(within(fiche()).getByRole('button', { name: 'Fermer la facture' }))
    expect(screen.queryByTestId('facture-panneau')).toBeNull()
    expect(adresse()).toBe('')
  })

  it('une relance préparée n’est dite envoyée qu’après confirmation', async () => {
    api.get.mockResolvedValue({ data: [{ id: 1, kind: 'note', body: 'Lien WhatsApp (rappel) généré', created_at: '2026-12-28T10:00:00Z' }] })
    const user = userEvent.setup()
    ouvrir('?id=2')
    expect(await within(fiche()).findByText(/Message préparé le 28\/12.*Envoyé \?/)).toBeInTheDocument()
    expect(within(fiche()).queryByText(/^Envoyée le/)).toBeNull()
    ventesApi.getRelancesFacture.mockResolvedValue({ data: [{ id: 3, date: '2026-12-28', niveau_nom: '' }] })
    await user.click(within(fiche()).getByRole('button', { name: 'Oui, envoyé' }))
    expect(ventesApi.relancerFacture).toHaveBeenCalledWith(2, { note: 'Message WhatsApp envoyé au client' })
    expect(await within(fiche()).findByText(/^Envoyée le 28\/12/)).toBeInTheDocument()
  })

  it('au téléphone : des cartes aux valeurs nommées, et la fiche prend toute la page', async () => {
    ecran.telephone = true
    const user = userEvent.setup()
    ouvrir()
    const carte = screen.getByRole('button', { name: 'Mme Hind Squalli' }).closest('tr')
    expect(carte).toHaveTextContent(/Reste 37\s000\sMAD/)
    expect(carte).toHaveTextContent(/total 67\s000/)
    await user.click(screen.getByRole('button', { name: 'Mme Hind Squalli' }))
    expect(screen.queryByRole('table')).toBeNull()
    await user.click(within(fiche()).getByRole('button', { name: 'Retour à la liste' }))
    expect(screen.getByRole('table', { name: 'Factures' })).toBeInTheDocument()
  })
})
