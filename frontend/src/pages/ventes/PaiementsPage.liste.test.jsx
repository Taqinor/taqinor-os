import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import CONTRAT_FACTURE from '../../../../backend/django_core/apps/facturation/contract_samples/facture_encaissable.json'

/* La liste des encaissements : onglets et total qui se suivent, recherche, tri et
   filtres gardés dans l'adresse, carte au téléphone, et « Noter un paiement » qui
   passe par le dialogue de paiement existant. */

vi.mock('../../api/ventesApi', async () => {
  const { default: base } = (await import('../../test/mocksVentesEcrans.js')).ventesApiPaiements()
  return { default: { ...base, getFactures: vi.fn(), getFacture: vi.fn(), enregistrerPaiement: vi.fn() } }
})
vi.mock('../../api/axios', async () => (await import('../../test/mocksFicheFacture.js')).axiosVide())
const droits = vi.hoisted(() => ({ encaisser: true }))
vi.mock('../../hooks/useHasPermission', async () => ({
  ...(await import('../../test/mocksVentesEcrans.js')).permissionsRefusees(),
  useEstDirecteur: () => false,
  useHasPermission: (c) => c === 'encaisser' && droits.encaisser,
}))
const ecran = vi.hoisted(() => ({ telephone: false }))
vi.mock('../../hooks/useEstTelephone', () => ({ default: () => ecran.telephone }))

import ventesApi from '../../api/ventesApi'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import PaiementsPage from './PaiementsPage'

const paiement = (id, client_nom, montant, date_paiement, plus = {}) => ({
  id, facture: 100 + id, facture_reference: `FAC-202612-000${id}`, client: id, client_nom, montant,
  date_paiement, mode: 'virement', mode_display: 'Virement', statut: 'encaisse', ...plus,
})
const PAIEMENTS = [
  paiement(1, 'Mme Hind Squalli', '30000.00', '2026-12-21'),
  paiement(2, 'M. Karim Bennis', '68900.00', '2026-12-22'),
  paiement(3, 'M. Youssef Tazi', '25950.00', '2027-01-08', { mode: 'cheque', mode_display: 'Chèque', statut: 'rejete' }),
]
const FACTURE = { ...CONTRAT_FACTURE.exemple, statut: 'emise', encaissable: true, montant_du: '41250.00' }

let adresse
function Adresse() {
  const { search } = useLocation()
  return <output data-testid="adresse">{search}</output>
}
const ouvrir = (chemin = '/ventes/paiements') => render(
  <ThemeProvider><MemoryRouter initialEntries={[chemin]}><PaiementsPage /><Adresse /></MemoryRouter></ThemeProvider>,
)
const clients = () => screen.getAllByRole('row').slice(1).map((l) => PAIEMENTS.find((p) => l.textContent.includes(p.client_nom)).id)

beforeEach(() => {
  vi.clearAllMocks()
  droits.encaisser = true
  ecran.telephone = false
  adresse = () => screen.getByTestId('adresse').textContent
  ventesApi.getPaiements.mockResolvedValue({ data: PAIEMENTS })
  ventesApi.getFactures.mockResolvedValue({ data: { count: 1, next: null, results: [FACTURE] } })
  ventesApi.getFacture.mockResolvedValue({ data: FACTURE })
  ventesApi.enregistrerPaiement.mockResolvedValue({ data: { ...FACTURE, statut: 'payee' } })
})

describe('Encaissements — la liste', () => {
  it('compte par onglet, et le total suit la vue et la recherche', async () => {
    const user = userEvent.setup()
    ouvrir()
    const total = await screen.findByTestId('paiements-total')
    expect(total).toHaveTextContent(/^2 paiements reçus, 98\s900\sMAD au total$/)
    expect(screen.getByRole('tab', { name: 'Tous 3' })).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), '68 900')
    expect(clients()).toEqual([2])
    expect(total).toHaveTextContent(/^1 paiement reçu, 68\s900\sMAD au total$/)
    expect(screen.getByRole('tab', { name: 'Rejetés 0' })).toBeInTheDocument()
  })

  it('le plus récent d’abord ; trier par montant s’écrit dans l’adresse', async () => {
    const user = userEvent.setup()
    ouvrir()
    await screen.findByTestId('paiements-total')
    expect(clients()).toEqual([3, 2, 1])
    await user.click(screen.getByRole('button', { name: 'Montant' }))
    expect(clients()).toEqual([2, 1, 3])
    expect(adresse()).toBe('?tri=-montant')
  })

  it('une adresse rechargée rend la même vue, la même recherche et le même tri', async () => {
    ouvrir('/ventes/paiements?vue=recus&tri=client&mode=virement')
    await screen.findByTestId('paiements-total')
    expect(clients()).toEqual([2, 1])
    expect(screen.getByRole('tab', { name: /^Reçus/ })).toHaveAttribute('data-state', 'active')
    expect(screen.getByRole('button', { name: 'Filtres, 1 en place' })).toBeInTheDocument()
  })

  it('au téléphone : une carte par paiement, chaque valeur nommée, l’état sous « Filtres »', async () => {
    ecran.telephone = true
    const user = userEvent.setup()
    ouvrir('/ventes/paiements?vue=recus')
    await screen.findByTestId('paiements-total')
    expect(screen.queryByRole('tablist')).toBeNull()
    const carte = screen.getByText('Mme Hind Squalli').closest('tr')
    expect(carte).toHaveTextContent(/30\s000\sMAD/)
    expect(carte).toHaveTextContent('Virement, reçu le 21/12')
    await user.click(screen.getByRole('button', { name: 'Filtres, 1 en place' }))
    expect(await screen.findByLabelText('Paiements')).toHaveTextContent('Reçus (2)')
  })
})

describe('Encaissements — noter un paiement', () => {
  it('un virement absent se cherche dans les factures, puis s’enregistre par le geste existant', async () => {
    const user = userEvent.setup()
    ouvrir()
    await screen.findByTestId('paiements-total')
    await user.type(screen.getByRole('searchbox'), '41250')
    await user.click(screen.getByRole('button', { name: 'Chercher « 41250 » dans les factures à encaisser' }))
    const liste = await screen.findByRole('list', { name: 'Factures à encaisser' })
    await user.click(within(liste).getByRole('button', { name: new RegExp(FACTURE.reference) }))
    const montant = await screen.findByLabelText(/Montant \(MAD\)/)
    expect(montant).toHaveValue(41250)
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(ventesApi.enregistrerPaiement).toHaveBeenCalledTimes(1))
    expect(ventesApi.enregistrerPaiement.mock.calls[0][0]).toBe(FACTURE.id)
    expect(ventesApi.enregistrerPaiement.mock.calls[0][1].montant).toBe(41250)
    await waitFor(() => expect(ventesApi.getPaiements).toHaveBeenCalledTimes(2))
  })

  it('sans le droit `encaisser`, ni « Noter » ni « Importer »', async () => {
    droits.encaisser = false
    ouvrir()
    await screen.findByTestId('paiements-total')
    expect(screen.queryByRole('button', { name: 'Noter un paiement' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Importer un relevé bancaire' })).toBeNull()
  })
})
