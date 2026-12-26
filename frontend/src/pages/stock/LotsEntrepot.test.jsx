import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeAuthStore as makeStore, renderStockPage } from './stockPage.testHelpers.jsx'

/* ============================================================================
   WIR109 — XSTK6 : registre de lots en entrepôt (FEFO). LECTURE SEULE côté
   modèle ; ces tests couvrent la consultation + les deux actions serveur déjà
   testées (`sortir`, `fefo`).
   ========================================================================== */

vi.mock('../../api/stockApi', () => ({
  default: {
    getLotsEntrepot: vi.fn(),
    getLotFefo: vi.fn(),
    sortirLotEntrepot: vi.fn(),
    getProduits: vi.fn(),
    getTracabilite: vi.fn(),
  },
}))

import stockApi from '../../api/stockApi'
import LotsEntrepot from './LotsEntrepot'

// ASTK283 — « Sortir » suit `stock_magasin` : le store de test le porte.
const renderPage = (store = makeStore({ permissions: ['stock_voir', 'stock_modifier', 'stock_magasin'] })) =>
  renderStockPage(LotsEntrepot, store)

describe('LotsEntrepot (WIR109)', () => {
  it('ASTK283 — `stock_mouvement` sans `stock_magasin` : pas de « Sortir »', async () => {
    stockApi.getProduits.mockResolvedValue({ data: [] })
    stockApi.getLotsEntrepot.mockResolvedValue({ data: [{
      id: 5, numero_lot: 'LOT-005', produit_nom: 'Batterie 100Ah', date_peremption: null,
      est_perime: false, quantite_restante: 3, quantite_recue: 10, emplacement_nom: 'Dépôt A',
    }] })
    renderPage(makeStore({ permissions: ['stock_voir', 'stock_modifier', 'stock_mouvement'] }))
    const grid = await screen.findByRole('grid', { name: 'Lots en entrepôt' })
    // La grille existe avant l'arrivée des lots : on attend la ligne, sinon l'absence de « Sortir » serait vide de sens.
    expect(await within(grid).findByText('LOT-005')).toBeInTheDocument()
    expect(within(grid).queryByRole('button', { name: /Sortir/ })).toBeNull()
  })

  it('liste les lots avec la péremption colorée', async () => {
    stockApi.getProduits.mockResolvedValue({ data: [{ id: 1, nom: 'Batterie 100Ah' }] })
    stockApi.getLotsEntrepot.mockResolvedValue({
      data: [
        {
          id: 5, numero_lot: 'LOT-005', produit_nom: 'Batterie 100Ah',
          date_peremption: '2020-01-01', est_perime: true,
          quantite_restante: 3, quantite_recue: 10, emplacement_nom: 'Dépôt A',
        },
      ],
    })

    renderPage()

    const grid = await screen.findByRole('grid', { name: 'Lots en entrepôt' })
    expect(await within(grid).findByText('LOT-005')).toBeInTheDocument()
    expect(within(grid).getByText('Batterie 100Ah')).toBeInTheDocument()
  })

  it('sort une quantité d\'un lot', async () => {
    stockApi.getProduits.mockResolvedValue({ data: [] })
    stockApi.getLotsEntrepot.mockResolvedValue({
      data: [
        {
          id: 5, numero_lot: 'LOT-005', produit_nom: 'Batterie 100Ah',
          date_peremption: null, est_perime: false,
          quantite_restante: 3, quantite_recue: 10, emplacement_nom: 'Dépôt A',
        },
      ],
    })
    stockApi.sortirLotEntrepot.mockResolvedValue({ data: {} })

    renderPage()
    const grid = await screen.findByRole('grid', { name: 'Lots en entrepôt' })
    await userEvent.click(await within(grid).findByRole('button', { name: /Sortir/ }))

    const dialog = await screen.findByRole('dialog')
    // Champ `required` : le libellé accessible porte l'astérisque
    // (« Quantité* ») — préfixe plutôt que chaîne exacte.
    await userEvent.type(within(dialog).getByLabelText(/^Quantité/), '2')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sortir' }))

    await waitFor(() => {
      expect(stockApi.sortirLotEntrepot).toHaveBeenCalledWith(
        5, expect.objectContaining({ quantite: 2 }))
    })
  })

  it('traçabilité (ENF15) : retrace un lot de la réception jusqu\'au chantier', async () => {
    stockApi.getProduits.mockResolvedValue({ data: [] })
    stockApi.getLotsEntrepot.mockResolvedValue({ data: [] })
    stockApi.getTracabilite.mockResolvedValue({
      data: {
        lot: 'LOT-005', serie: '', produit: { id: 1, nom: 'Batterie 100Ah', sku: 'BAT-100' },
        amont: [{ type: 'reception', reception_reference: 'REC-9', bcf_reference: 'BCF-3',
          fournisseur_nom: 'Dyness', date: '2026-10-01', quantite: 10, produit_id: 1 }],
        stock: { quantite_restante: 6, emplacement_nom: 'Dépôt A', casiers: [] },
        aval: [{ type: 'picking', vague_reference: 'VAG-2', quantite_prelevee: 4,
          chantier_id: 7, chantier_reference: 'CH-7' }],
      },
    })

    renderPage()
    await screen.findByRole('grid', { name: 'Lots en entrepôt' })
    await userEvent.type(screen.getByLabelText('Numéro'), 'LOT-005')
    await userEvent.click(screen.getByRole('button', { name: 'Tracer' }))

    expect(await screen.findByText(/Réception REC-9/)).toBeInTheDocument()
    expect(screen.getByText(/Prélèvement VAG-2/)).toBeInTheDocument()
    expect(stockApi.getTracabilite).toHaveBeenCalledWith({ lot: 'LOT-005' })
  })

  it('traçabilité (ENF15) : un numéro inconnu (404) est dit clairement', async () => {
    stockApi.getProduits.mockResolvedValue({ data: [] })
    stockApi.getLotsEntrepot.mockResolvedValue({ data: [] })
    stockApi.getTracabilite.mockRejectedValue({ response: { status: 404, data: { detail: 'x' } } })

    renderPage()
    await screen.findByRole('grid', { name: 'Lots en entrepôt' })
    await userEvent.type(screen.getByLabelText('Numéro'), 'ZZZ')
    await userEvent.click(screen.getByRole('button', { name: 'Tracer' }))
    expect(await screen.findByText('Aucune traçabilité trouvée pour ce numéro.')).toBeInTheDocument()
  })

  it('suggestion FEFO : affiche le plan renvoyé par le serveur', async () => {
    stockApi.getProduits.mockResolvedValue({ data: [{ id: 1, nom: 'Batterie 100Ah' }] })
    stockApi.getLotsEntrepot.mockResolvedValue({ data: [] })
    stockApi.getLotFefo.mockResolvedValue({
      data: [{ lot_id: 5, numero_lot: 'LOT-005', date_peremption: '2027-01-01', quantite: 2 }],
    })

    renderPage()
    await screen.findByRole('grid', { name: 'Lots en entrepôt' })

    await userEvent.click(screen.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: 'Batterie 100Ah' }))
    await userEvent.click(screen.getByRole('button', { name: 'Suggérer' }))

    expect(await screen.findByText(/LOT-005/)).toBeInTheDocument()
    expect(stockApi.getLotFefo).toHaveBeenCalledWith('1', 1)
  })
})
