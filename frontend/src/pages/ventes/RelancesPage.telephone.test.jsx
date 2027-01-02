import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

// La liste « Relances / Impayés » à 390 px : des cartes comme les autres listes du téléphone ; au bureau, rien ne bouge.
const ROWS = [
  { id: 1, reference: 'FAC-001', client_id: 1, client_nom: 'ACME SARL', montant_du: 1000, niveau: null,
    date_echeance: '2026-12-01', jours_retard: 32, nb_relances: 2 },
  { id: 2, reference: 'FAC-002', client_id: 2, client_nom: 'Globex', montant_du: 128450.5, niveau: null,
    date_echeance: '2027-01-20', jours_retard: 0, nb_relances: 0 },
]
vi.mock('../../api/ventesApi', () => ({ default: { getRelances: vi.fn() } }))
vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: [] })) } }))
vi.mock('../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import ventesApi from '../../api/ventesApi'
import RelancesPage from './RelancesPage'
import { polyfillResizeObserver } from '../../test/selectNatif'

const ecran = (largeur) => {
  window.matchMedia = (media) => ({
    media, matches: largeur <= Number(/max-width: (\d+)px/.exec(media)?.[1] ?? 0),
    addEventListener: () => {}, removeEventListener: () => {},
  })
}
const ouvrir = async (largeur) => {
  ecran(largeur)
  render(<MemoryRouter><RelancesPage /></MemoryRouter>)
  return screen.findByRole('table', { name: 'Factures à relancer' })
}
const references = (table) => within(table).getAllByText(/^FAC-/).map((e) => e.textContent)

beforeAll(polyfillResizeObserver)
beforeEach(() => { ventesApi.getRelances.mockResolvedValue({ data: ROWS }) })
afterEach(() => { cleanup(); delete window.matchMedia })

describe('RelancesPage au téléphone (390 px)', () => {
  it('le tableau devient des cartes, chaque valeur porte son nom', async () => {
    const table = await ouvrir(390)
    // `.data-table` est la classe que la feuille de style rend en cartes sous 768 px.
    expect(table).toHaveClass('data-table')
    const carte = within(table).getByText('FAC-002').closest('tr')
    const noms = [...carte.querySelectorAll('td[data-label]')].map((td) => td.dataset.label)
    expect(noms).toEqual(expect.arrayContaining(['Facture', 'Client', 'Échéance', 'Dû', 'Retard', 'Niveau', 'Promesse']))
    expect(carte.querySelector('td[data-label="Dû"]')).toHaveTextContent(/128.450,50/)
  })

  it('l’en-tête masqué ne fait perdre ni « Tout sélectionner » ni le tri par dû', async () => {
    const user = userEvent.setup()
    const table = await ouvrir(390)
    await user.click(screen.getByRole('button', { name: 'Trier par montant dû' }))
    expect(references(table)).toEqual(['FAC-002', 'FAC-001'])
    await user.click(screen.getByText('Tout sélectionner'))
    await waitFor(() => expect(screen.getByRole('button', { name: /Relancer la sélection \(2\)/ })).toBeInTheDocument())
  })
})

describe('RelancesPage au bureau (1280 px)', () => {
  it('garde le tableau d’avant, sans barre de téléphone', async () => {
    const table = await ouvrir(1280)
    expect(table).not.toHaveClass('data-table')
    expect(screen.queryByRole('button', { name: /Trier par montant dû/ })).toBeNull()
    expect(screen.getAllByRole('checkbox', { name: 'Tout sélectionner' })).toHaveLength(1)
  })
})
